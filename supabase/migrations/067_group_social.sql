-- ============================================================================
-- 067: Guruh ichidagi aloqa — G5 (docs/groups-vision-2026-12.md)
-- ============================================================================
-- Telegram guruhisiz ishlash uchun:
--   * Sardor e'loni: groups.announcement (+ a'zolarga bildirishnoma).
--   * Reaksiyalar: tasdiqlangan bajarilishga olov / qarsak / kuch.
--   * Turtki: bugun hali bajarmagan a'zoga eslatma (bir kishiga kuniga 1 marta).
--   * Rad etilganda a'zoga bildirishnoma.
--   * Reyting ko'rinishi: hammasi / faqat top-3 / faqat o'zim (sardor doim
--     hammasini ko'radi). Bu yumshoq ko'rinish sozlamasi — loglar RLS bo'yicha
--     guruh a'zolariga baribir ochiq.
--
-- Bildirishnomalar: title = guruh nomi, body = parametr (ism / matn / odat),
-- type = group_*. Mijoz matnni o'z tilida yig'adi (NotificationBell).
--
-- 066 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Ustunlar
-- ----------------------------------------------------------------------------
ALTER TABLE groups ADD COLUMN IF NOT EXISTS announcement text;
ALTER TABLE groups ADD COLUMN IF NOT EXISTS announcement_at timestamptz;
ALTER TABLE groups ADD COLUMN IF NOT EXISTS rating_mode text NOT NULL DEFAULT 'full';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'groups_rating_mode_check') THEN
    ALTER TABLE groups ADD CONSTRAINT groups_rating_mode_check CHECK (rating_mode IN ('full', 'top3', 'self'));
  END IF;
END $$;

-- Ko'rinadigan ism (utils/publicName.ts bilan bir xil tartib)
CREATE OR REPLACE FUNCTION public._public_name(p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(NULLIF(btrim(full_name), ''), NULLIF(btrim(display_name), ''),
                  CASE WHEN NULLIF(btrim(username), '') IS NOT NULL THEN '@' || btrim(username) END, '?')
  FROM profiles WHERE id = p_user_id;
$$;
REVOKE EXECUTE ON FUNCTION public._public_name(uuid) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Sardor e'loni
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_group_announcement(p_group_id uuid, p_text text)
RETURNS groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text text := NULLIF(btrim(COALESCE(p_text, '')), '');
  v_prev_at timestamptz;
  v_group groups;
BEGIN
  SELECT announcement_at INTO v_prev_at FROM groups WHERE id = p_group_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF v_text IS NOT NULL AND length(v_text) > 500 THEN
    RAISE EXCEPTION 'announcement_too_long';
  END IF;

  UPDATE groups
  SET announcement = v_text,
      announcement_at = CASE WHEN v_text IS NULL THEN NULL ELSE now() END
  WHERE id = p_group_id
  RETURNING * INTO v_group;

  -- Yangi e'lon — a'zolarga xabar. Imlo tuzatish (10 daqiqa ichida qayta
  -- saqlash) hammani qayta bezovta qilmaydi.
  IF v_text IS NOT NULL AND (v_prev_at IS NULL OR v_prev_at < now() - interval '10 minutes') THEN
    INSERT INTO notifications (user_id, title, body, type, link)
    SELECT gm.user_id, v_group.name, left(v_text, 200), 'group_announcement', 'groups/' || p_group_id
    FROM group_members gm
    WHERE gm.group_id = p_group_id AND gm.user_id <> auth.uid();
  END IF;

  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_group_announcement(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.set_group_announcement(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Reyting ko'rinishi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_group_rating_mode(p_group_id uuid, p_mode text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM groups WHERE id = p_group_id) THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('full', 'top3', 'self') THEN
    RAISE EXCEPTION 'invalid_mode';
  END IF;

  UPDATE groups SET rating_mode = p_mode WHERE id = p_group_id;
  RETURN p_mode;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_group_rating_mode(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.set_group_rating_mode(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Reaksiyalar
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_log_reactions (
  log_id uuid NOT NULL REFERENCES group_habit_logs(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('fire', 'clap', 'strong')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (log_id, user_id, kind)
);
CREATE INDEX IF NOT EXISTS idx_group_log_reactions_group ON group_log_reactions(group_id, created_at DESC);

ALTER TABLE group_log_reactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "group_log_reactions_select" ON group_log_reactions;
CREATE POLICY "group_log_reactions_select" ON group_log_reactions FOR SELECT TO authenticated
  USING (is_group_member(group_id, auth.uid()) OR is_site_admin());
REVOKE INSERT, UPDATE, DELETE ON group_log_reactions FROM anon, authenticated;
GRANT SELECT ON group_log_reactions TO authenticated;

-- true — qo'shildi, false — olib tashlandi
CREATE OR REPLACE FUNCTION public.toggle_group_reaction(p_log_id uuid, p_kind text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_log group_habit_logs;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('fire', 'clap', 'strong') THEN
    RAISE EXCEPTION 'invalid_reaction';
  END IF;
  SELECT * INTO v_log FROM group_habit_logs WHERE id = p_log_id;
  IF v_log.id IS NULL THEN
    RAISE EXCEPTION 'log_not_found';
  END IF;
  IF NOT is_group_member(v_log.group_id, v_uid) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  IF v_log.user_id = v_uid THEN
    RAISE EXCEPTION 'cannot_react_own';
  END IF;
  IF NOT COALESCE(v_log.completed, false)
     OR COALESCE(v_log.approval_status, 'approved') NOT IN ('approved', 'auto') THEN
    RAISE EXCEPTION 'log_not_approved';
  END IF;

  DELETE FROM group_log_reactions WHERE log_id = p_log_id AND user_id = v_uid AND kind = p_kind;
  IF FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO group_log_reactions (log_id, group_id, user_id, kind)
  VALUES (p_log_id, v_log.group_id, v_uid, p_kind);
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.toggle_group_reaction(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.toggle_group_reaction(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Turtki
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_nudges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  from_user uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  to_user uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  nudge_date date NOT NULL DEFAULT tashkent_today(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, from_user, to_user, nudge_date)
);
CREATE INDEX IF NOT EXISTS idx_group_nudges_from ON group_nudges(from_user, nudge_date);

ALTER TABLE group_nudges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "group_nudges_select_own" ON group_nudges;
CREATE POLICY "group_nudges_select_own" ON group_nudges FOR SELECT TO authenticated
  USING (from_user = auth.uid() OR to_user = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON group_nudges FROM anon, authenticated;
GRANT SELECT ON group_nudges TO authenticated;

CREATE OR REPLACE FUNCTION public.nudge_member(p_group_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := tashkent_today();
  v_group_name text;
BEGIN
  SELECT name INTO v_group_name FROM groups WHERE id = p_group_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_member(p_group_id, v_uid) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  IF p_user_id = v_uid THEN
    RAISE EXCEPTION 'cannot_nudge_self';
  END IF;
  IF NOT is_group_member(p_group_id, p_user_id) THEN
    RAISE EXCEPTION 'not_member';
  END IF;
  IF EXISTS (
    SELECT 1 FROM group_habit_logs
    WHERE group_id = p_group_id AND user_id = p_user_id AND log_date = v_today
      AND COALESCE(completed, false) AND COALESCE(approval_status, 'approved') <> 'rejected'
  ) THEN
    RAISE EXCEPTION 'already_done';
  END IF;
  IF (SELECT count(*) FROM group_nudges WHERE from_user = v_uid AND nudge_date = v_today) >= 30 THEN
    RAISE EXCEPTION 'nudge_limit';
  END IF;

  INSERT INTO group_nudges (group_id, from_user, to_user, nudge_date)
  VALUES (p_group_id, v_uid, p_user_id, v_today)
  ON CONFLICT (group_id, from_user, to_user, nudge_date) DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'already_nudged';
  END IF;

  INSERT INTO notifications (user_id, title, body, type, link)
  VALUES (p_user_id, v_group_name, _public_name(v_uid), 'group_nudge', 'groups/' || p_group_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.nudge_member(uuid, uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.nudge_member(uuid, uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. Rad etilganda a'zoga xabar
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._notify_group_log_rejected()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
    INSERT INTO notifications (user_id, title, body, type, link)
    SELECT NEW.user_id, g.name, COALESCE(gh.name, ''), 'group_rejected', 'groups/' || NEW.group_id
    FROM groups g
    LEFT JOIN group_habits gh ON gh.id = NEW.group_habit_id
    WHERE g.id = NEW.group_id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._notify_group_log_rejected() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_group_log_rejected ON group_habit_logs;
CREATE TRIGGER trg_notify_group_log_rejected
  AFTER UPDATE OF approval_status ON group_habit_logs
  FOR EACH ROW
  WHEN (NEW.approval_status = 'rejected' AND OLD.approval_status IS DISTINCT FROM 'rejected')
  EXECUTE FUNCTION _notify_group_log_rejected();

-- ----------------------------------------------------------------------------
-- 7. Realtime: reaksiyalar darhol ko'rinsin
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'group_log_reactions'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE group_log_reactions;
  END IF;
END $$;

COMMIT;
