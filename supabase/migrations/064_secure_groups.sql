-- ============================================================================
-- 064: Guruhlar xavfsizligi va tangalar (tekshiruv G1, docs/groups-audit-2026-12.md)
-- ============================================================================
-- Qisqacha:
--   * Guruh yaratish va qo'shilish faqat RPC orqali (create_group, join_group).
--     Avval har kim group_members'ga role='admin' bilan o'zini yoza olardi va
--     barcha taklif kodlari hammaga ochiq edi.
--   * Guruh ma'lumotlarini (a'zolar, odatlar, loglar, izohlar, jamoalar,
--     haftalik g'oliblar) faqat shu guruh a'zolari (va sayt admini) ko'radi.
--     Realtime ham RLS'ga bo'ysunadi.
--   * group_habit_logs ga to'g'ridan-to'g'ri INSERT yopildi (faqat
--     log_group_habit RPC). Log sanasi faqat ochiq kun (bugun / ertalab 09:00
--     gacha kecha), odat shu guruhga tegishli bo'lishi shart.
--   * Sardor/co-admin o'z logini kutmaydi — avtomatik tasdiqlanadi ('auto').
--   * Tasdiqlangan log rad etilsa — guruh orqali berilgan mukofot qaytariladi.
--   * Eski, o'tmish sanaga yozilgan loglar tasdiqlansa ham mukofot berilmaydi.
--   * Guruh odati o'chirilganda tarix saqlanadi (archived_at), a'zolarning
--     o'zlari avval yaratgan shaxsiy odatlariga tegilmaydi (created_by_group).
--   * Haftalik sovrin: Toshkent haftasi, faqat a'zolar, kamida 3 a'zoli guruh.
--   * Telegram xabari bitta log uchun bir marta (notified_at).
--
-- Butun fayl bitta tranzaksiya. Qayta ishga tushirish xavfsiz (idempotent).
-- DIQQAT: ilovaning eski versiyalari (bu migratsiyagacha yig'ilgan APK)
-- guruh yarata/qo'shila olmaydi — yangi versiya RPC ishlatadi.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. A'zolik yordamchisi (SECURITY DEFINER — group_members RLS'ida rekursiya yo'q)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id uuid, p_uid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT p_uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM group_members WHERE group_id = p_group_id AND user_id = p_uid
  );
$$;
REVOKE EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_group_admin(uuid, uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.is_group_admin(uuid, uuid) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Yangi ustunlar
-- ----------------------------------------------------------------------------
ALTER TABLE group_habits      ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE group_habit_logs  ADD COLUMN IF NOT EXISTS notified_at timestamptz;
ALTER TABLE group_habit_links ADD COLUMN IF NOT EXISTS created_by_group boolean;

-- Mavjud bog'lanishlar: shaxsiy odat guruh odatidan OLDIN yaratilgan bo'lsa —
-- bu a'zoning o'z odati (034 nomi bo'yicha bog'lagan), guruhga tegishli emas.
UPDATE group_habit_links gl
SET created_by_group = NOT (h.created_at < gh.created_at)
FROM habits h, group_habits gh
WHERE gl.created_by_group IS NULL
  AND h.id = gl.habit_id
  AND gh.id = gl.group_habit_id;
UPDATE group_habit_links SET created_by_group = true WHERE created_by_group IS NULL;
ALTER TABLE group_habit_links ALTER COLUMN created_by_group SET DEFAULT true;
ALTER TABLE group_habit_links ALTER COLUMN created_by_group SET NOT NULL;

-- Taklif kodlari takrorlanmasin (takrorlar bo'lsa — indeks qo'yilmaydi, xato yo'q)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM groups WHERE invite_code IS NOT NULL
    GROUP BY upper(invite_code) HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS groups_invite_code_upper_key ON groups (upper(invite_code));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. RLS: faqat a'zolar ko'radi, yozish faqat RPC orqali
-- ----------------------------------------------------------------------------
-- groups
DROP POLICY IF EXISTS "groups_select" ON groups;
CREATE POLICY "groups_select" ON groups FOR SELECT TO authenticated
  USING (admin_id = auth.uid() OR is_group_member(id, auth.uid()) OR is_site_admin());
DROP POLICY IF EXISTS "groups_insert_own" ON groups;
REVOKE INSERT ON groups FROM anon, authenticated;

-- group_members
DROP POLICY IF EXISTS "group_members_select" ON group_members;
CREATE POLICY "group_members_select" ON group_members FOR SELECT TO authenticated
  USING (is_group_member(group_id, auth.uid()) OR is_site_admin());
DROP POLICY IF EXISTS "group_members_insert_self" ON group_members;
REVOKE INSERT, UPDATE ON group_members FROM anon, authenticated;

-- group_habits (yozish create/update/delete_group_habit RPC orqali)
DROP POLICY IF EXISTS "group_habits_select" ON group_habits;
CREATE POLICY "group_habits_select" ON group_habits FOR SELECT TO authenticated
  USING (is_group_member(group_id, auth.uid()) OR is_site_admin());
REVOKE INSERT, UPDATE, DELETE ON group_habits FROM anon, authenticated;

-- group_habit_logs (yozish log_group_habit / approve / reject RPC orqali)
DROP POLICY IF EXISTS "group_habit_logs_select" ON group_habit_logs;
CREATE POLICY "group_habit_logs_select" ON group_habit_logs FOR SELECT TO authenticated
  USING (is_group_member(group_id, auth.uid()) OR is_site_admin());
DROP POLICY IF EXISTS "group_habit_logs_insert_own" ON group_habit_logs;
DROP POLICY IF EXISTS "group_habit_logs_update_own" ON group_habit_logs;
-- Mijoz loglarni faqat RPC orqali yozadi (003 dagi ustun GRANT'i ham olinadi)
REVOKE INSERT, UPDATE, DELETE ON group_habit_logs FROM anon, authenticated;

-- group_subteams / group_subteam_members
DROP POLICY IF EXISTS "group_subteams_select" ON group_subteams;
CREATE POLICY "group_subteams_select" ON group_subteams FOR SELECT TO authenticated
  USING (is_group_member(group_id, auth.uid()) OR is_site_admin());
DROP POLICY IF EXISTS "group_subteam_members_select" ON group_subteam_members;
CREATE POLICY "group_subteam_members_select" ON group_subteam_members FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM group_subteams st
    WHERE st.id = group_subteam_members.subteam_id
      AND (is_group_member(st.group_id, auth.uid()) OR is_site_admin())
  ));

-- group_habit_links
DROP POLICY IF EXISTS "group_habit_links_select" ON group_habit_links;
CREATE POLICY "group_habit_links_select" ON group_habit_links FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM group_habits gh
    WHERE gh.id = group_habit_links.group_habit_id AND is_group_member(gh.group_id, auth.uid())
  ));

-- member_goals
DROP POLICY IF EXISTS "member_goals_select" ON member_goals;
CREATE POLICY "member_goals_select" ON member_goals FOR SELECT TO authenticated
  USING (is_group_member(group_id, auth.uid()) OR is_site_admin());

-- group_weekly_winners
DROP POLICY IF EXISTS "group_weekly_winners_select" ON group_weekly_winners;
CREATE POLICY "group_weekly_winners_select" ON group_weekly_winners FOR SELECT TO authenticated
  USING (is_group_member(group_id, auth.uid()) OR is_site_admin());

-- ----------------------------------------------------------------------------
-- 4. Guruh yaratish / qo'shilish
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._new_invite_code()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_code text;
BEGIN
  LOOP
    -- 8 belgi, 0-9A-F (gen_random_uuid — kriptografik tasodifiy)
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM groups WHERE upper(invite_code) = v_code);
  END LOOP;
  RETURN v_code;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._new_invite_code() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_group(p_name text)
RETURNS groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text := btrim(COALESCE(p_name, ''));
  v_group groups;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND COALESCE(is_banned, false)) THEN
    RAISE EXCEPTION 'banned';
  END IF;
  IF length(v_name) < 1 OR length(v_name) > 60 THEN
    RAISE EXCEPTION 'invalid_name';
  END IF;

  INSERT INTO groups (name, admin_id, invite_code)
  VALUES (v_name, v_uid, _new_invite_code())
  RETURNING * INTO v_group;

  INSERT INTO group_members (group_id, user_id, role)
  VALUES (v_group.id, v_uid, 'admin');

  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_group(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.create_group(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.join_group(p_code text)
RETURNS groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_group groups;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND COALESCE(is_banned, false)) THEN
    RAISE EXCEPTION 'banned';
  END IF;

  SELECT * INTO v_group FROM groups
  WHERE upper(invite_code) = upper(btrim(COALESCE(p_code, '')))
  LIMIT 1;
  IF v_group.id IS NULL THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF EXISTS (SELECT 1 FROM group_members WHERE group_id = v_group.id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'already_member';
  END IF;

  -- Rol har doim 'member' (sardorlikni faqat asosiy sardor beradi)
  INSERT INTO group_members (group_id, user_id, role)
  VALUES (v_group.id, v_uid, 'member');

  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_group(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.join_group(text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Guruh odatlari: arxivlash va a'zolarning o'z odatlarini himoyalash
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_group_habit(
  p_group_id uuid, p_name text, p_emoji text, p_type text, p_target_value integer, p_unit text
)
RETURNS group_habits
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_habit group_habits;
  v_member RECORD;
  v_personal_habit_id uuid;
  v_by_group boolean;
BEGIN
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Faqat sardor yoki admin odat qo''sha oladi';
  END IF;

  INSERT INTO group_habits(group_id, name, emoji, type, target_value, unit)
  VALUES (p_group_id, p_name, p_emoji, COALESCE(p_type, 'positive'), COALESCE(p_target_value, 1), COALESCE(p_unit, ''))
  RETURNING * INTO v_habit;

  FOR v_member IN SELECT user_id FROM group_members WHERE group_id = p_group_id LOOP
    v_by_group := false;
    SELECT id INTO v_personal_habit_id
    FROM habits
    WHERE user_id = v_member.user_id AND is_active = true
      AND lower(btrim(name)) = lower(btrim(v_habit.name))
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_personal_habit_id IS NULL THEN
      INSERT INTO habits(user_id, name, emoji, type, target_value, unit, is_active)
      VALUES (v_member.user_id, v_habit.name, v_habit.emoji, v_habit.type, v_habit.target_value, v_habit.unit, true)
      RETURNING id INTO v_personal_habit_id;
      v_by_group := true;
    END IF;

    INSERT INTO group_habit_links(group_habit_id, user_id, habit_id, created_by_group)
    VALUES (v_habit.id, v_member.user_id, v_personal_habit_id, v_by_group)
    ON CONFLICT (group_habit_id, user_id) DO NOTHING;
  END LOOP;

  RETURN v_habit;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_group_habit(
  p_habit_id uuid, p_name text, p_emoji text, p_type text, p_target_value integer, p_unit text
)
RETURNS group_habits
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
  v_habit group_habits;
BEGIN
  SELECT group_id INTO v_group_id FROM group_habits WHERE id = p_habit_id AND archived_at IS NULL;
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'Odat topilmadi';
  END IF;
  IF NOT is_group_admin(v_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Faqat sardor yoki admin tahrirlay oladi';
  END IF;

  UPDATE group_habits
  SET name = p_name, emoji = p_emoji, type = COALESCE(p_type, 'positive'),
      target_value = COALESCE(p_target_value, 1), unit = COALESCE(p_unit, '')
  WHERE id = p_habit_id
  RETURNING * INTO v_habit;

  -- Faqat guruh yaratgan nusxalar yangilanadi (a'zoning o'z odati — o'ziniki)
  UPDATE habits h
  SET name = v_habit.name, emoji = v_habit.emoji, type = v_habit.type,
      target_value = v_habit.target_value, unit = v_habit.unit
  FROM group_habit_links gl
  WHERE gl.group_habit_id = p_habit_id AND gl.habit_id = h.id AND gl.created_by_group;

  RETURN v_habit;
END;
$$;

-- O'chirish = arxivlash: a'zolarning tarixi va ochkolari saqlanadi.
CREATE OR REPLACE FUNCTION public.delete_group_habit(p_habit_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
BEGIN
  SELECT group_id INTO v_group_id FROM group_habits WHERE id = p_habit_id AND archived_at IS NULL;
  IF v_group_id IS NULL THEN
    RETURN;
  END IF;
  IF NOT is_group_admin(v_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Faqat sardor yoki admin o''chira oladi';
  END IF;

  UPDATE habits h
  SET is_active = false
  FROM group_habit_links gl
  WHERE gl.group_habit_id = p_habit_id AND gl.habit_id = h.id AND gl.created_by_group;

  UPDATE group_habits SET archived_at = now() WHERE id = p_habit_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.provision_group_habits_for_new_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gh RECORD;
  v_personal_habit_id uuid;
  v_by_group boolean;
BEGIN
  FOR v_gh IN SELECT * FROM group_habits WHERE group_id = NEW.group_id AND archived_at IS NULL LOOP
    IF NOT EXISTS (SELECT 1 FROM group_habit_links WHERE group_habit_id = v_gh.id AND user_id = NEW.user_id) THEN
      v_by_group := false;
      SELECT id INTO v_personal_habit_id
      FROM habits
      WHERE user_id = NEW.user_id AND is_active = true
        AND lower(btrim(name)) = lower(btrim(v_gh.name))
      ORDER BY created_at ASC
      LIMIT 1;

      IF v_personal_habit_id IS NULL THEN
        INSERT INTO habits(user_id, name, emoji, type, target_value, unit, is_active)
        VALUES (NEW.user_id, v_gh.name, v_gh.emoji, v_gh.type, v_gh.target_value, v_gh.unit, true)
        RETURNING id INTO v_personal_habit_id;
        v_by_group := true;
      END IF;

      INSERT INTO group_habit_links(group_habit_id, user_id, habit_id, created_by_group)
      VALUES (v_gh.id, NEW.user_id, v_personal_habit_id, v_by_group)
      ON CONFLICT (group_habit_id, user_id) DO NOTHING;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_provision_group_habits ON group_members;
CREATE TRIGGER trg_provision_group_habits
AFTER INSERT ON group_members
FOR EACH ROW EXECUTE FUNCTION provision_group_habits_for_new_member();

-- ----------------------------------------------------------------------------
-- 6. Belgilash, tasdiqlash, rad etish
-- ----------------------------------------------------------------------------
-- Guruh orqali mukofot: faqat log o'z kunida (yoki ertasi kuni) yozilgan
-- bo'lsa. Eski, o'tmish sanaga yozilgan loglar tasdiqlansa ham mukofot yo'q.
CREATE OR REPLACE FUNCTION public._group_reward_on_approve(p_log_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_log RECORD;
  v_linked_habit_id uuid;
BEGIN
  SELECT ghl.group_habit_id, ghl.user_id, ghl.log_date, ghl.reps, ghl.completed, ghl.created_at
    INTO v_log
  FROM group_habit_logs ghl WHERE ghl.id = p_log_id;

  IF v_log.user_id IS NULL OR NOT COALESCE(v_log.completed, false) THEN
    RETURN;
  END IF;
  IF v_log.log_date < (v_log.created_at AT TIME ZONE 'Asia/Tashkent')::date - 1 THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_log.user_id AND COALESCE(is_banned, false)) THEN
    RETURN;
  END IF;

  SELECT habit_id INTO v_linked_habit_id
  FROM group_habit_links
  WHERE group_habit_id = v_log.group_habit_id AND user_id = v_log.user_id;

  IF v_linked_habit_id IS NOT NULL THEN
    -- Bitta (a'zo, odat, kun) uchun ilova, bot va guruh birgalikda eng ko'pi
    -- bilan bitta mukofot beradi (reward_ledger).
    PERFORM _set_habit_status(v_log.user_id, v_linked_habit_id, v_log.log_date, 'done',
                              GREATEST(1, COALESCE(v_log.reps, 1)), 'group');
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._group_reward_on_approve(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_group_habit(
  p_group_habit_id uuid,
  p_group_id uuid,
  p_log_date date,
  p_completed boolean,
  p_reps integer,
  p_proof_note text
)
RETURNS group_habit_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_auto boolean;
  v_row group_habit_logs;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND COALESCE(is_banned, false)) THEN
    RAISE EXCEPTION 'banned';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = p_group_id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'Siz bu guruh a''zosi emassiz';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM group_habits
    WHERE id = p_group_habit_id AND group_id = p_group_id AND archived_at IS NULL
  ) THEN
    RAISE EXCEPTION 'habit_not_found';
  END IF;
  IF NOT is_log_date_open(p_log_date) THEN
    RAISE EXCEPTION 'date_locked';
  END IF;

  -- Sardor/co-admin o'zini o'zi tekshirmaydi: logi darhol tasdiqlanadi
  v_auto := is_group_admin(p_group_id, v_uid) AND COALESCE(p_completed, false);

  INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, reps, proof_note,
                                approval_status, approved_by, approved_at)
  VALUES (p_group_habit_id, p_group_id, v_uid, p_log_date, p_completed, GREATEST(1, COALESCE(p_reps, 1)), p_proof_note,
          CASE WHEN v_auto THEN 'auto' ELSE 'pending' END,
          CASE WHEN v_auto THEN v_uid END,
          CASE WHEN v_auto THEN now() END)
  ON CONFLICT (group_habit_id, user_id, log_date)
  DO UPDATE SET
    completed = EXCLUDED.completed,
    reps = EXCLUDED.reps,
    proof_note = EXCLUDED.proof_note,
    -- Qayta yuborish = yangi ko'rib chiqish so'rovi
    approval_status = EXCLUDED.approval_status,
    approved_by = EXCLUDED.approved_by,
    approved_at = EXCLUDED.approved_at,
    reject_reason = NULL
  RETURNING * INTO v_row;

  IF v_auto THEN
    PERFORM _group_reward_on_approve(v_row.id);
  END IF;

  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.log_group_habit(uuid, uuid, date, boolean, integer, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.log_group_habit(uuid, uuid, date, boolean, integer, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.approve_group_log(p_log_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
BEGIN
  SELECT group_id INTO v_group_id FROM group_habit_logs WHERE id = p_log_id;
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'Log topilmadi';
  END IF;
  IF NOT is_group_admin(v_group_id, auth.uid()) AND NOT is_site_admin() THEN
    RAISE EXCEPTION 'Faqat guruh sardori yoki sayt admini tasdiqlashi mumkin';
  END IF;

  UPDATE group_habit_logs
  SET approval_status = 'approved', approved_by = auth.uid(), approved_at = now(), reject_reason = NULL
  WHERE id = p_log_id;

  PERFORM _group_reward_on_approve(p_log_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.approve_group_log(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.approve_group_log(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_group_log(p_log_id uuid, p_reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_log RECORD;
  v_linked_habit_id uuid;
BEGIN
  SELECT group_id, group_habit_id, user_id, log_date
    INTO v_log
  FROM group_habit_logs WHERE id = p_log_id;
  IF v_log.group_id IS NULL THEN
    RAISE EXCEPTION 'Log topilmadi';
  END IF;
  IF NOT is_group_admin(v_log.group_id, auth.uid()) AND NOT is_site_admin() THEN
    RAISE EXCEPTION 'Faqat guruh sardori yoki sayt admini rad etishi mumkin';
  END IF;

  UPDATE group_habit_logs
  SET approval_status = 'rejected', approved_by = auth.uid(), approved_at = NULL,
      reject_reason = NULLIF(left(btrim(COALESCE(p_reason, '')), 500), '')
  WHERE id = p_log_id;

  -- Guruh orqali berilgan mukofot qaytariladi. A'zo shaxsiy ro'yxatida o'zi
  -- belgilagan bo'lsa (source <> 'group') — unga tegilmaydi.
  SELECT habit_id INTO v_linked_habit_id
  FROM group_habit_links
  WHERE group_habit_id = v_log.group_habit_id AND user_id = v_log.user_id;

  IF v_linked_habit_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM reward_ledger
    WHERE user_id = v_log.user_id AND habit_id = v_linked_habit_id AND log_date = v_log.log_date
      AND active AND source = 'group'
  ) THEN
    PERFORM _set_habit_status(v_log.user_id, v_linked_habit_id, v_log.log_date, 'neutral', 1, 'group');
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.reject_group_log(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.reject_group_log(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. Haftalik sovrin
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_group_week(p_group_id uuid)
RETURNS TABLE(user_id uuid, display_name text, score integer, reward integer, already_settled boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- O'tgan (tugagan) hafta, Dushanba-Yakshanba, Toshkent vaqti
  v_week_start date := (date_trunc('week', tashkent_today())::date - 7);
  v_week_end date := v_week_start + 6;
  v_existing_id uuid;
  v_winner_id uuid;
  v_winner_score integer;
  v_reward integer := 20;
BEGIN
  IF NOT is_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Siz bu guruh a''zosi emassiz';
  END IF;

  SELECT gw.id INTO v_existing_id FROM group_weekly_winners gw
    WHERE gw.group_id = p_group_id AND gw.week_start = v_week_start;

  IF v_existing_id IS NOT NULL THEN
    RETURN QUERY
      SELECT gw.user_id, p.display_name, gw.score, gw.reward, true
      FROM group_weekly_winners gw JOIN profiles p ON p.id = gw.user_id
      WHERE gw.id = v_existing_id;
    RETURN;
  END IF;

  -- Yolg'iz (yoki 2 kishilik) guruh har hafta o'ziga sovrin bermasin
  IF (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = p_group_id) < 3 THEN
    RETURN;
  END IF;

  SELECT hl.user_id,
         SUM(LEAST(100, ROUND((hl.reps::numeric / COALESCE(mg.current_target, 1)) * 100)))::integer AS total_score
  INTO v_winner_id, v_winner_score
  FROM group_habit_logs hl
  JOIN group_members gm ON gm.group_id = hl.group_id AND gm.user_id = hl.user_id
  LEFT JOIN member_goals mg ON mg.group_habit_id = hl.group_habit_id AND mg.user_id = hl.user_id
  WHERE hl.group_id = p_group_id
    AND hl.completed = true
    AND hl.approval_status IN ('approved', 'auto')
    AND hl.log_date BETWEEN v_week_start AND v_week_end
  GROUP BY hl.user_id
  ORDER BY total_score DESC, COUNT(*) DESC, MIN(hl.created_at) ASC
  LIMIT 1;

  IF v_winner_id IS NULL OR COALESCE(v_winner_score, 0) <= 0 THEN
    RETURN;
  END IF;

  INSERT INTO group_weekly_winners(group_id, week_start, user_id, score, reward)
    VALUES (p_group_id, v_week_start, v_winner_id, v_winner_score, v_reward)
  ON CONFLICT (group_id, week_start) DO NOTHING;
  IF NOT FOUND THEN
    -- Parallel chaqiruv allaqachon hisoblab bo'ldi
    RETURN QUERY
      SELECT gw.user_id, p.display_name, gw.score, gw.reward, true
      FROM group_weekly_winners gw JOIN profiles p ON p.id = gw.user_id
      WHERE gw.group_id = p_group_id AND gw.week_start = v_week_start;
    RETURN;
  END IF;

  PERFORM _lock_user_rewards(v_winner_id);
  PERFORM _apply_balance(v_winner_id, 0, v_reward, 0);

  RETURN QUERY
    SELECT p.id, p.display_name, v_winner_score, v_reward, false
    FROM profiles p WHERE p.id = v_winner_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.settle_group_week(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.settle_group_week(uuid) TO authenticated;

COMMIT;
