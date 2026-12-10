-- ============================================================================
-- 080: Audit qoldiqlari — isbot fayli va RLS tezligi (docs/groups-audit-2026-12.md)
-- ============================================================================
--   1. Majburiy rasm/ovozli isbot: belgidagi fayl yo'li haqiqatan omborda
--      ('group-proofs') bo'lishi shart. Avval yo'lni qo'lda yozib, faylsiz
--      "isbot" berish mumkin edi. Faqat yangi/o'zgargan yo'l tekshiriladi
--      (14 kundan keyin o'chirilgan eski rasmlar loglarga tegmaydi).
--   2. RLS: siyosatlar har qatorda is_group_member() chaqirardi. Endi
--      foydalanuvchining guruhlari bir marta olinadi (my_group_ids()) va
--      qatorlar shu ro'yxat bilan solishtiriladi — natija o'sha, tezroq.
--
-- 079 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Isbot fayli mavjudligi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._group_proof_exists(p_path text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v boolean;
BEGIN
  -- Ombor sxemasi yo'q muhitda (mahalliy test) — tekshiruv o'tkazib yuboriladi
  IF to_regclass('storage.objects') IS NULL THEN
    RETURN true;
  END IF;
  EXECUTE 'SELECT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = $1 AND name = $2)'
    INTO v USING 'group-proofs', p_path;
  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._group_proof_exists(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._check_group_proof_files()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.proof_path IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.proof_path IS DISTINCT FROM OLD.proof_path)
     AND NOT _group_proof_exists(NEW.proof_path) THEN
    RAISE EXCEPTION 'proof_missing';
  END IF;
  IF NEW.voice_path IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.voice_path IS DISTINCT FROM OLD.voice_path)
     AND NOT _group_proof_exists(NEW.voice_path) THEN
    RAISE EXCEPTION 'voice_missing';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._check_group_proof_files() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_check_group_proof_files ON group_habit_logs;
CREATE TRIGGER trg_check_group_proof_files
  BEFORE INSERT OR UPDATE OF proof_path, voice_path ON group_habit_logs
  FOR EACH ROW EXECUTE FUNCTION public._check_group_proof_files();

-- ----------------------------------------------------------------------------
-- 2. RLS: guruhlar ro'yxati bir marta
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.my_group_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT group_id FROM group_members WHERE user_id = auth.uid();
$$;
REVOKE EXECUTE ON FUNCTION public.my_group_ids() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.my_group_ids() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_admin_group_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM groups WHERE admin_id = auth.uid()
  UNION
  SELECT group_id FROM group_members WHERE user_id = auth.uid() AND role = 'admin';
$$;
REVOKE EXECUTE ON FUNCTION public.my_admin_group_ids() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.my_admin_group_ids() TO authenticated;

DROP POLICY IF EXISTS "groups_select" ON groups;
CREATE POLICY "groups_select" ON groups FOR SELECT TO authenticated
  USING (admin_id = (SELECT auth.uid()) OR id IN (SELECT public.my_group_ids()) OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS "group_members_select" ON group_members;
CREATE POLICY "group_members_select" ON group_members FOR SELECT TO authenticated
  USING (group_id IN (SELECT public.my_group_ids()) OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS "group_habits_select" ON group_habits;
CREATE POLICY "group_habits_select" ON group_habits FOR SELECT TO authenticated
  USING (group_id IN (SELECT public.my_group_ids()) OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS "group_habit_logs_select" ON group_habit_logs;
CREATE POLICY "group_habit_logs_select" ON group_habit_logs FOR SELECT TO authenticated
  USING (group_id IN (SELECT public.my_group_ids()) OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS "group_subteams_select" ON group_subteams;
CREATE POLICY "group_subteams_select" ON group_subteams FOR SELECT TO authenticated
  USING (group_id IN (SELECT public.my_group_ids()) OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS "group_subteam_members_select" ON group_subteam_members;
CREATE POLICY "group_subteam_members_select" ON group_subteam_members FOR SELECT TO authenticated
  USING (subteam_id IN (SELECT st.id FROM group_subteams st WHERE st.group_id IN (SELECT public.my_group_ids()))
         OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS "member_goals_select" ON member_goals;
CREATE POLICY "member_goals_select" ON member_goals FOR SELECT TO authenticated
  USING (group_id IN (SELECT public.my_group_ids()) OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS "group_weekly_winners_select" ON group_weekly_winners;
CREATE POLICY "group_weekly_winners_select" ON group_weekly_winners FOR SELECT TO authenticated
  USING (group_id IN (SELECT public.my_group_ids()) OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS "group_log_reactions_select" ON group_log_reactions;
CREATE POLICY "group_log_reactions_select" ON group_log_reactions FOR SELECT TO authenticated
  USING (group_id IN (SELECT public.my_group_ids()) OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS "group_challenges_select" ON group_challenges;
CREATE POLICY "group_challenges_select" ON group_challenges FOR SELECT TO authenticated
  USING (group_id IN (SELECT public.my_group_ids()) OR (SELECT public.is_site_admin()));

DROP POLICY IF EXISTS group_badges_select ON group_badges;
CREATE POLICY group_badges_select ON group_badges
  FOR SELECT USING (group_id IN (SELECT public.my_group_ids()));

-- Yashirilgan izohni egasi va sardorlar ko'radi (074 dagi kabi)
DROP POLICY IF EXISTS group_log_comments_select ON group_log_comments;
CREATE POLICY group_log_comments_select ON group_log_comments
  FOR SELECT USING (
    group_id IN (SELECT public.my_group_ids())
    AND (NOT hidden OR user_id = (SELECT auth.uid()) OR group_id IN (SELECT public.my_admin_group_ids()))
  );

COMMIT;
