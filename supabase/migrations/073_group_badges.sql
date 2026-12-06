-- ============================================================================
-- 073: Guruh nishonlari — G11 (docs/groups-vision-2026-12.md, D8)
-- ============================================================================
--   * "Birga N kun" (30 / 100 / 365): guruh yaratilganiga N kun, kamida 2 a'zo.
--   * "N ta bajarilish" (100 / 1000 / 10000): guruhdagi jami tasdiqlangan
--     (yoki avtomatik) bajarilishlar.
--   * "Mukammal hafta" (har hafta alohida): tugagan haftada (Du–Ya) hafta
--     boshida a'zo bo'lgan hamma ishtirokchi (sinfda kuzatuvchilarsiz, kamida 2)
--     har bir rejadagi odatni har kuni bajargan. Oxirgi 4 tugagan hafta
--     tekshiriladi (guruh har kuni ochilmasa ham o'tkazib yuborilmaydi).
-- Nishonlar serverda hisoblanadi (settle_group_badges — guruh ochilganda,
-- cron'siz, 069 dagi kabi). Yangi nishon — a'zolarga bildirishnoma
-- ('group_badge'; har turdan faqat eng yuqorisi, ovozsizlarga kelmaydi).
-- Jamoalar musobaqasi (D6) va tendensiya (G3) — ilovada.
--
-- 072 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Jadval
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  badge text NOT NULL,
  period date,                      -- "Mukammal hafta" uchun — haftaning dushanbasi
  earned_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS group_badges_uniq
  ON group_badges (group_id, badge, (COALESCE(period, '2000-01-01'::date)));
CREATE INDEX IF NOT EXISTS group_badges_group_idx ON group_badges (group_id, earned_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'group_badges_badge_check') THEN
    ALTER TABLE group_badges ADD CONSTRAINT group_badges_badge_check CHECK (badge IN (
      'together_30', 'together_100', 'together_365',
      'total_100', 'total_1000', 'total_10000',
      'perfect_week'));
  END IF;
END $$;

ALTER TABLE group_badges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS group_badges_select ON group_badges;
CREATE POLICY group_badges_select ON group_badges
  FOR SELECT USING (is_group_member(group_id, auth.uid()));
REVOKE INSERT, UPDATE, DELETE ON group_badges FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. "Mukammal hafta" tekshiruvi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._group_week_perfect(p_group_id uuid, p_week date)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  WITH m AS (
    -- Hafta boshida a'zo bo'lgan ishtirokchilar
    SELECT gm.user_id FROM group_members gm
    WHERE gm.group_id = p_group_id
      AND (gm.joined_at AT TIME ZONE 'Asia/Tashkent')::date <= p_week
      AND NOT _is_class_observer(p_group_id, gm.user_id)
  ), s AS (
    -- Rejadagi (odat, kun) juftliklari
    SELECT h.id AS habit_id, d::date AS d
    FROM group_habits h
    CROSS JOIN generate_series(p_week::timestamp, (p_week + 6)::timestamp, interval '1 day') d
    WHERE h.group_id = p_group_id
      AND (h.created_at AT TIME ZONE 'Asia/Tashkent')::date <= d::date
      AND (h.archived_at IS NULL OR (h.archived_at AT TIME ZONE 'Asia/Tashkent')::date > d::date)
      AND extract(isodow FROM d)::int = ANY (_normalize_days(h.days_of_week))
  )
  SELECT (SELECT count(*) FROM m) >= 2
     AND EXISTS (SELECT 1 FROM s)
     AND NOT EXISTS (
       SELECT 1 FROM m CROSS JOIN s
       WHERE NOT EXISTS (
         SELECT 1 FROM group_habit_logs l
         WHERE l.group_habit_id = s.habit_id AND l.user_id = m.user_id AND l.log_date = s.d
           AND l.completed IS NOT FALSE
           AND (l.approval_status IS NULL OR l.approval_status IN ('approved', 'auto'))
       )
     );
$$;
REVOKE EXECUTE ON FUNCTION public._group_week_perfect(uuid, date) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Nishonlarni hisoblash — guruh ochilganda (a'zo chaqiradi)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_group_badges(p_group_id uuid)
RETURNS SETOF group_badges
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := tashkent_today();
  v_group groups;
  v_age int;
  v_members int;
  v_total int;
  v_this_week date := date_trunc('week', tashkent_today())::date;
  v_week date;
  v_new group_badges[] := '{}';
  v_row group_badges;
  v_notify text[] := '{}';
  v_best text;
BEGIN
  IF NOT is_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  SELECT * INTO v_group FROM groups WHERE id = p_group_id;

  v_age := v_today - (v_group.created_at AT TIME ZONE 'Asia/Tashkent')::date;
  SELECT count(*) INTO v_members FROM group_members WHERE group_id = p_group_id;
  SELECT count(*) INTO v_total FROM group_habit_logs
  WHERE group_id = p_group_id AND completed IS NOT FALSE
    AND (approval_status IS NULL OR approval_status IN ('approved', 'auto'));

  -- Birga N kun
  IF v_members >= 2 THEN
    FOR v_row IN
      INSERT INTO group_badges (group_id, badge)
      SELECT p_group_id, b FROM (VALUES ('together_30', 30), ('together_100', 100), ('together_365', 365)) x(b, n)
      WHERE v_age >= n
      ON CONFLICT DO NOTHING
      RETURNING *
    LOOP v_new := v_new || v_row; END LOOP;
  END IF;

  -- N ta bajarilish
  FOR v_row IN
    INSERT INTO group_badges (group_id, badge)
    SELECT p_group_id, b FROM (VALUES ('total_100', 100), ('total_1000', 1000), ('total_10000', 10000)) x(b, n)
    WHERE v_total >= n
    ON CONFLICT DO NOTHING
    RETURNING *
  LOOP v_new := v_new || v_row; END LOOP;

  -- Mukammal hafta: oxirgi 4 tugagan hafta, guruh yaratilganidan keyingilari
  FOR k IN REVERSE 4..1 LOOP
    v_week := v_this_week - 7 * k;
    CONTINUE WHEN v_week < (v_group.created_at AT TIME ZONE 'Asia/Tashkent')::date;
    CONTINUE WHEN EXISTS (SELECT 1 FROM group_badges WHERE group_id = p_group_id AND badge = 'perfect_week' AND period = v_week);
    IF _group_week_perfect(p_group_id, v_week) THEN
      FOR v_row IN
        INSERT INTO group_badges (group_id, badge, period) VALUES (p_group_id, 'perfect_week', v_week)
        ON CONFLICT DO NOTHING
        RETURNING *
      LOOP v_new := v_new || v_row; END LOOP;
    END IF;
  END LOOP;

  IF array_length(v_new, 1) IS NULL THEN RETURN; END IF;

  -- Bildirishnoma: har turdan faqat eng yuqorisi (bir ochilishda spam bo'lmasin)
  SELECT b.badge INTO v_best FROM unnest(v_new) b WHERE b.badge LIKE 'together_%'
  ORDER BY split_part(b.badge, '_', 2)::int DESC LIMIT 1;
  IF v_best IS NOT NULL THEN v_notify := v_notify || v_best; END IF;
  v_best := NULL;
  SELECT b.badge INTO v_best FROM unnest(v_new) b WHERE b.badge LIKE 'total_%'
  ORDER BY split_part(b.badge, '_', 2)::int DESC LIMIT 1;
  IF v_best IS NOT NULL THEN v_notify := v_notify || v_best; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_new) b WHERE b.badge = 'perfect_week') THEN
    v_notify := v_notify || 'perfect_week'::text;
  END IF;

  INSERT INTO notifications (user_id, title, body, type, link)
  SELECT gm.user_id, v_group.name, n, 'group_badge', 'groups/' || p_group_id
  FROM group_members gm CROSS JOIN unnest(v_notify) n
  WHERE gm.group_id = p_group_id;

  RETURN QUERY SELECT * FROM unnest(v_new);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.settle_group_badges(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.settle_group_badges(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Ovozsiz a'zolarga nishon xabari ham kelmaydi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._mute_group_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.link LIKE 'groups/%'
     AND NEW.type IN ('group_nudge', 'group_announcement', 'group_challenge', 'group_challenge_goal',
                      'group_challenge_done', 'group_join_request', 'group_badge')
     AND EXISTS (
       SELECT 1 FROM group_members
       WHERE group_id = _uuid_or_null(split_part(NEW.link, '/', 2)) AND user_id = NEW.user_id AND muted
     ) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
