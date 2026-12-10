-- ============================================================================
-- 079: Guruhlar auditi — xavfsizlik va tezlik (docs/groups-audit-2026-12.md, 2-qism)
-- ============================================================================
--   1. Bildirishnomalar: mijoz endi faqat 'follow' va 'contact_request'
--      yozadi. Avval istalgan turdagi (group_* ham) soxta xabar yozib,
--      /api/push orqali boshqa odamga push yuborish mumkin edi.
--   2. member_goals: mijoz yozuvi yopildi (current_target = 0 haftalik
--      sovrinni buzardi, takror qatorlar ballni ko'paytirardi).
--   3. Haftalik sovrin: sinfda o'qituvchi (kuzatuvchi) qatnashmaydi.
--   4. Bitta belgidagi miqdor (reps) chegaralangan: maqsadning 10 barobari,
--      kamida 100 — bir kishi umumiy maqsadni yolg'iz yopib qo'ymasin.
--   5. Chiqarilgan a'zo 30 kun ochiq guruhga kod bilan qayta kira olmaydi
--      (so'rov rejimida sardor tasdiqlasa — mumkin).
--   6. group_members: to'g'ridan-to'g'ri DELETE yopildi (faqat leave_group /
--      kick_member — egasi "egalikni topshirish"ni chetlab o'tmasin).
--   7. Indekslar: group_habit_logs (guruh+sana, guruh+a'zo+sana),
--      group_members (a'zo), group_habits (guruh).
--   8. guardian_child_report: arxiv sanasi Toshkent vaqtida.
--
-- 078 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Bildirishnomalar
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "notifications_insert_any" ON notifications;
DROP POLICY IF EXISTS notifications_insert_client ON notifications;
CREATE POLICY notifications_insert_client ON notifications
  FOR INSERT TO authenticated
  WITH CHECK (type IN ('follow', 'contact_request') AND user_id <> auth.uid());

-- ----------------------------------------------------------------------------
-- 2. member_goals
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "member_goals_write_own" ON member_goals;
REVOKE INSERT, UPDATE, DELETE ON member_goals FROM anon, authenticated;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'member_goals_target_positive') THEN
    ALTER TABLE member_goals ADD CONSTRAINT member_goals_target_positive CHECK (current_target > 0) NOT VALID;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. Haftalik sovrin — kuzatuvchilarsiz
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
  IF (SELECT COUNT(*) FROM group_members gm
      WHERE gm.group_id = p_group_id AND NOT _is_class_observer(p_group_id, gm.user_id)) < 3 THEN
    RETURN;
  END IF;

  SELECT hl.user_id,
         SUM(LEAST(100, ROUND((hl.reps::numeric / COALESCE(NULLIF(mg.current_target, 0), 1)) * 100)))::integer AS total_score
  INTO v_winner_id, v_winner_score
  FROM group_habit_logs hl
  JOIN group_members gm ON gm.group_id = hl.group_id AND gm.user_id = hl.user_id
  -- 079: bitta maqsad (takror qatorlar ballni ko'paytirmasin), nolga bo'linmasin
  LEFT JOIN (
    SELECT g.group_habit_id, g.user_id, max(g.current_target) AS current_target
    FROM member_goals g GROUP BY g.group_habit_id, g.user_id
  ) mg ON mg.group_habit_id = hl.group_habit_id AND mg.user_id = hl.user_id
  WHERE hl.group_id = p_group_id
    AND NOT _is_class_observer(p_group_id, hl.user_id)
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

-- ----------------------------------------------------------------------------
-- 4. Miqdor chegarasi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._clamp_group_log_reps()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target integer;
BEGIN
  IF NEW.reps IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT COALESCE(target_value, 1) INTO v_target FROM group_habits WHERE id = NEW.group_habit_id;
  NEW.reps := LEAST(GREATEST(NEW.reps, 0), GREATEST(COALESCE(v_target, 1) * 10, 100));
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._clamp_group_log_reps() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_clamp_group_log_reps ON group_habit_logs;
CREATE TRIGGER trg_clamp_group_log_reps
  BEFORE INSERT OR UPDATE OF reps ON group_habit_logs
  FOR EACH ROW EXECUTE FUNCTION public._clamp_group_log_reps();

-- ----------------------------------------------------------------------------
-- 5. Chiqarilganlar
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_kicks (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kicked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
ALTER TABLE group_kicks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON group_kicks FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.kick_member(p_group_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_target_role text;
BEGIN
  SELECT admin_id INTO v_admin_id FROM groups WHERE id = p_group_id;
  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF p_user_id = v_admin_id THEN
    RAISE EXCEPTION 'cannot_kick_owner';
  END IF;

  SELECT role INTO v_target_role
  FROM group_members WHERE group_id = p_group_id AND user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_member';
  END IF;
  -- Co-adminni faqat asosiy sardor chiqaradi
  IF v_target_role = 'admin' AND auth.uid() <> v_admin_id THEN
    RAISE EXCEPTION 'only_owner_can_kick_admin';
  END IF;

  DELETE FROM group_subteam_members
  WHERE user_id = p_user_id
    AND subteam_id IN (SELECT id FROM group_subteams WHERE group_id = p_group_id);
  DELETE FROM group_members WHERE group_id = p_group_id AND user_id = p_user_id;

  INSERT INTO group_kicks (group_id, user_id) VALUES (p_group_id, p_user_id)
  ON CONFLICT (group_id, user_id) DO UPDATE SET kicked_at = now();
END;
$$;
REVOKE EXECUTE ON FUNCTION public.kick_member(uuid, uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.kick_member(uuid, uuid) TO authenticated;

-- Ochiq guruhga 30 kun ichida qaytib bo'lmaydi; so'rov rejimida sardor
-- tasdiqlasa (decide_join_request) — qo'shiladi va yozuv o'chadi.
CREATE OR REPLACE FUNCTION public._group_kick_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM group_kicks k
             WHERE k.group_id = NEW.group_id AND k.user_id = NEW.user_id
               AND k.kicked_at > now() - interval '30 days') THEN
    IF (SELECT join_mode FROM groups WHERE id = NEW.group_id) IS DISTINCT FROM 'request' THEN
      RAISE EXCEPTION 'kicked_from_group';
    END IF;
  END IF;
  DELETE FROM group_kicks WHERE group_id = NEW.group_id AND user_id = NEW.user_id;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._group_kick_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_group_kick_guard ON group_members;
CREATE TRIGGER trg_group_kick_guard
  BEFORE INSERT ON group_members
  FOR EACH ROW EXECUTE FUNCTION public._group_kick_guard();

-- ----------------------------------------------------------------------------
-- 6. group_members — faqat RPC orqali
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "group_members_delete_self_or_admin" ON group_members;
REVOKE DELETE ON group_members FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. Indekslar
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS group_habit_logs_group_date_idx ON group_habit_logs (group_id, log_date DESC);
CREATE INDEX IF NOT EXISTS group_habit_logs_group_user_date_idx ON group_habit_logs (group_id, user_id, log_date);
CREATE INDEX IF NOT EXISTS group_members_user_idx ON group_members (user_id);
CREATE INDEX IF NOT EXISTS group_habits_group_idx ON group_habits (group_id);

-- ----------------------------------------------------------------------------
-- 8. Ota-ona hisoboti — Toshkent vaqti
-- ----------------------------------------------------------------------------
-- Farzandning sinf guruhlaridagi natijasi (oxirgi p_days kun, 1..60)
CREATE OR REPLACE FUNCTION public.guardian_child_report(p_student_id uuid, p_days integer DEFAULT 14)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from date := tashkent_today() - (LEAST(GREATEST(COALESCE(p_days, 14), 1), 60) - 1);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM guardian_links WHERE student_id = p_student_id AND guardian_id = auth.uid()) THEN
    RAISE EXCEPTION 'not_guardian';
  END IF;

  RETURN jsonb_build_object(
    'today', tashkent_today(),
    'from', v_from,
    'name', _public_name(p_student_id),
    'groups', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', g.id,
        'name', g.name,
        'joined_at', gm.joined_at,
        'habits', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', h.id, 'name', h.name, 'emoji', h.emoji, 'days_of_week', h.days_of_week,
            'created_at', h.created_at, 'archived_at', h.archived_at
          ) ORDER BY h.created_at)
          FROM group_habits h
          WHERE h.group_id = g.id AND (h.archived_at IS NULL OR (h.archived_at AT TIME ZONE 'Asia/Tashkent')::date >= v_from)), '[]'::jsonb),
        'logs', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'habit_id', l.group_habit_id, 'date', l.log_date,
            'status', CASE WHEN NOT COALESCE(l.completed, false) THEN 'undone'
                           ELSE COALESCE(l.approval_status, 'approved') END
          ))
          FROM group_habit_logs l
          WHERE l.group_id = g.id AND l.user_id = p_student_id AND l.log_date >= v_from), '[]'::jsonb)
      ) ORDER BY g.name)
      FROM group_members gm JOIN groups g ON g.id = gm.group_id
      WHERE gm.user_id = p_student_id AND g.kind = 'class'
        AND NOT is_group_admin(g.id, p_student_id)), '[]'::jsonb)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guardian_child_report(uuid, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.guardian_child_report(uuid, integer) TO authenticated;

COMMIT;
