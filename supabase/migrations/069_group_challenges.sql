-- ============================================================================
-- 069: Musobaqalar va umumiy maqsad — G7 (docs/groups-vision-2026-12.md)
-- ============================================================================
--   * Muddatli musobaqa (D1): "30 kunlik kitob" — boshlanish/tugash sanasi,
--     guruhning barcha a'zolari qatnashadi. Natija: har a'zo nechta kun
--     bajardi (odat rejadagi kunlar bo'yicha).
--   * Umumiy jamoa maqsadi (D2): "Birgalikda 1000 bet" — muddat ichidagi
--     tasdiqlangan bajarilishlar miqdori (reps) yig'iladi.
--   * Yaratish/o'chirish — faqat sardor/co-admin. Bir vaqtda ko'pi bilan 3
--     ta faol (yoki boshlanmagan) musobaqa; davomiyligi 1–90 kun.
--   * Yangi musobaqa, maqsadga yetish va yakun — a'zolarga bildirishnoma.
--     Yakun/maqsad cron'siz: a'zo guruhni ochganda settle_group_challenges()
--     o'z-o'zini tuzatadi (settle_group_week naqshi), xabar bir marta ketadi.
--   Guruh seriyasi (D4) va haftalik xulosa (D7) mavjud loglardan ilovada
--   hisoblanadi — bazaga o'zgarish kerak emas.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS group_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('daily', 'team')),
  group_habit_id uuid REFERENCES group_habits(id) ON DELETE SET NULL,
  target integer CHECK (target IS NULL OR target > 0),
  start_date date NOT NULL,
  end_date date NOT NULL,
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  goal_reached_at timestamptz,
  finished_at timestamptz,
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_group_challenges_group ON group_challenges(group_id, end_date DESC);

ALTER TABLE group_challenges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "group_challenges_select" ON group_challenges;
CREATE POLICY "group_challenges_select" ON group_challenges FOR SELECT TO authenticated
  USING (is_group_member(group_id, auth.uid()) OR is_site_admin());
REVOKE INSERT, UPDATE, DELETE ON group_challenges FROM anon, authenticated;
GRANT SELECT ON group_challenges TO authenticated;

-- Musobaqa muddatidagi umumiy miqdor (faqat tasdiqlangan bajarilishlar)
CREATE OR REPLACE FUNCTION public._challenge_total(p_challenge group_challenges)
RETURNS bigint
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT COALESCE(sum(GREATEST(1, COALESCE(l.reps, 1))), 0)
  FROM group_habit_logs l
  WHERE l.group_id = p_challenge.group_id
    AND l.completed
    AND (l.approval_status IS NULL OR l.approval_status IN ('approved', 'auto'))
    AND l.log_date BETWEEN p_challenge.start_date AND p_challenge.end_date
    AND (p_challenge.group_habit_id IS NULL OR l.group_habit_id = p_challenge.group_habit_id);
$$;
REVOKE EXECUTE ON FUNCTION public._challenge_total(group_challenges) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Yaratish
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_group_challenge(
  p_group_id uuid, p_title text, p_kind text, p_group_habit_id uuid,
  p_target integer, p_start_date date, p_end_date date
)
RETURNS group_challenges
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text := btrim(COALESCE(p_title, ''));
  v_today date := tashkent_today();
  v_group_name text;
  v_row group_challenges;
BEGIN
  SELECT name INTO v_group_name FROM groups WHERE id = p_group_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF length(v_title) < 1 OR length(v_title) > 60 THEN
    RAISE EXCEPTION 'invalid_title';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('daily', 'team') THEN
    RAISE EXCEPTION 'invalid_kind';
  END IF;
  IF p_group_habit_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM group_habits WHERE id = p_group_habit_id AND group_id = p_group_id AND archived_at IS NULL
  ) THEN
    RAISE EXCEPTION 'habit_not_found';
  END IF;
  IF p_kind = 'team' AND (p_target IS NULL OR p_target < 1 OR p_target > 1000000) THEN
    RAISE EXCEPTION 'invalid_target';
  END IF;
  IF p_start_date IS NULL OR p_end_date IS NULL
     OR p_start_date < v_today OR p_start_date > v_today + 30
     OR p_end_date < p_start_date OR p_end_date - p_start_date + 1 > 90 THEN
    RAISE EXCEPTION 'invalid_dates';
  END IF;
  IF (SELECT count(*) FROM group_challenges WHERE group_id = p_group_id AND end_date >= v_today) >= 3 THEN
    RAISE EXCEPTION 'challenge_limit';
  END IF;

  INSERT INTO group_challenges (group_id, title, kind, group_habit_id, target, start_date, end_date, created_by)
  VALUES (p_group_id, v_title, p_kind, p_group_habit_id,
          CASE WHEN p_kind = 'team' THEN p_target ELSE NULL END,
          p_start_date, p_end_date, auth.uid())
  RETURNING * INTO v_row;

  INSERT INTO notifications (user_id, title, body, type, link)
  SELECT gm.user_id, v_group_name, v_title, 'group_challenge', 'groups/' || p_group_id
  FROM group_members gm
  WHERE gm.group_id = p_group_id AND gm.user_id <> auth.uid();

  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_group_challenge(uuid, text, text, uuid, integer, date, date) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.create_group_challenge(uuid, text, text, uuid, integer, date, date) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. O'chirish
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_group_challenge(p_challenge_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
BEGIN
  SELECT group_id INTO v_group_id FROM group_challenges WHERE id = p_challenge_id;
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'challenge_not_found';
  END IF;
  IF NOT is_group_admin(v_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  DELETE FROM group_challenges WHERE id = p_challenge_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.delete_group_challenge(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.delete_group_challenge(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Maqsad va yakun — bir marta xabar (UPDATE ... RETURNING: parallel
--    chaqiruvda ikkinchisi qatorni allaqachon belgilangan holda ko'radi)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_group_challenges(p_group_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := tashkent_today();
  v_group_name text;
  v_row group_challenges;
BEGIN
  IF NOT is_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  SELECT name INTO v_group_name FROM groups WHERE id = p_group_id;

  FOR v_row IN
    UPDATE group_challenges c
    SET goal_reached_at = now()
    WHERE c.group_id = p_group_id
      AND c.kind = 'team'
      AND c.goal_reached_at IS NULL
      AND c.start_date <= v_today
      AND _challenge_total(c) >= c.target
    RETURNING c.*
  LOOP
    INSERT INTO notifications (user_id, title, body, type, link)
    SELECT gm.user_id, v_group_name, v_row.title, 'group_challenge_goal', 'groups/' || p_group_id
    FROM group_members gm WHERE gm.group_id = p_group_id;
  END LOOP;

  FOR v_row IN
    UPDATE group_challenges c
    SET finished_at = now()
    WHERE c.group_id = p_group_id
      AND c.finished_at IS NULL
      AND c.end_date < v_today
    RETURNING c.*
  LOOP
    INSERT INTO notifications (user_id, title, body, type, link)
    SELECT gm.user_id, v_group_name, v_row.title, 'group_challenge_done', 'groups/' || p_group_id
    FROM group_members gm WHERE gm.group_id = p_group_id;
  END LOOP;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.settle_group_challenges(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.settle_group_challenges(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Realtime — yangi musobaqa ochiq sahifada darhol ko'rinadi
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'group_challenges'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE group_challenges;
  END IF;
END $$;

COMMIT;
