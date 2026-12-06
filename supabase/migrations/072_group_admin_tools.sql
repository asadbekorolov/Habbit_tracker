-- ============================================================================
-- 072: Boshqaruv — G10 (docs/groups-vision-2026-12.md)
-- ============================================================================
--   * Taklif kodini yangilash va muddati (F3): sardor/co-admin yangi kod
--     oladi (eski kod va QR darhol ishlamay qoladi), ixtiyoriy 1–30 kunlik
--     muddat bilan. Muddati o'tgan kod — 'invite_expired'.
--   * Qo'shilish so'rovi (F4): guruh "so'rov orqali" rejimida bo'lsa, kod
--     bilan kelgan foydalanuvchi a'zo bo'lmaydi — so'rov qoldiradi, sardorlar
--     bildirishnoma oladi, tasdiqlasa a'zo bo'ladi. Yangi ilova
--     join_or_request_group() ni chaqiradi; eski ilova join_group() bilan
--     so'rov rejimidagi guruhga kira olmaydi ('join_request_required').
--   * Ovozsiz rejim (F6): a'zo guruh bildirishnomalarini (turtki, e'lon,
--     musobaqa, qo'shilish so'rovi) va Telegram xabarlarini o'chiradi.
--     Shaxsiy natijalar (rad etildi, so'rov javobi) baribir keladi.
-- Hisobot (E5) va analitika (G1, G2) — ilovada.
--
-- 071 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Ustunlar
-- ----------------------------------------------------------------------------
ALTER TABLE groups ADD COLUMN IF NOT EXISTS invite_expires_at timestamptz;
ALTER TABLE groups ADD COLUMN IF NOT EXISTS join_mode text NOT NULL DEFAULT 'open';
ALTER TABLE group_members ADD COLUMN IF NOT EXISTS muted boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'groups_join_mode_check') THEN
    ALTER TABLE groups ADD CONSTRAINT groups_join_mode_check CHECK (join_mode IN ('open', 'request'));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Taklif kodi: yangilash va muddat
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reset_group_invite(p_group_id uuid, p_valid_days integer DEFAULT NULL)
RETURNS groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group groups;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM groups WHERE id = p_group_id) THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF p_valid_days IS NOT NULL AND p_valid_days <> 0 AND (p_valid_days < 1 OR p_valid_days > 30) THEN
    RAISE EXCEPTION 'invalid_days';
  END IF;

  UPDATE groups
  SET invite_code = _new_invite_code(),
      invite_expires_at = CASE WHEN COALESCE(p_valid_days, 0) = 0 THEN NULL ELSE now() + make_interval(days => p_valid_days) END
  WHERE id = p_group_id
  RETURNING * INTO v_group;
  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.reset_group_invite(uuid, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.reset_group_invite(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_group_join_mode(p_group_id uuid, p_mode text)
RETURNS groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group groups;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM groups WHERE id = p_group_id) THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('open', 'request') THEN
    RAISE EXCEPTION 'invalid_mode';
  END IF;
  UPDATE groups SET join_mode = p_mode WHERE id = p_group_id RETURNING * INTO v_group;
  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_group_join_mode(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.set_group_join_mode(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Qo'shilish so'rovlari
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid,
  decided_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS group_join_requests_pending_uq
  ON group_join_requests (group_id, user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS group_join_requests_user_idx ON group_join_requests (user_id, created_at);
ALTER TABLE group_join_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON group_join_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON group_join_requests TO authenticated;
DROP POLICY IF EXISTS "group_join_requests_select" ON group_join_requests;
CREATE POLICY "group_join_requests_select" ON group_join_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_group_admin(group_id, auth.uid()));

-- Kod bo'yicha guruh (muddati bilan); topilmasa / o'tgan bo'lsa — xato
CREATE OR REPLACE FUNCTION public._group_by_invite(p_code text)
RETURNS groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group groups;
BEGIN
  SELECT * INTO v_group FROM groups
  WHERE upper(invite_code) = upper(btrim(COALESCE(p_code, '')))
  LIMIT 1;
  IF v_group.id IS NULL THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF v_group.invite_expires_at IS NOT NULL AND v_group.invite_expires_at < now() THEN
    RAISE EXCEPTION 'invite_expired';
  END IF;
  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._group_by_invite(text) FROM PUBLIC, anon, authenticated;

-- Eski ilova: so'rov rejimidagi guruhga to'g'ridan-to'g'ri kirib bo'lmaydi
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
  v_group := _group_by_invite(p_code);
  IF EXISTS (SELECT 1 FROM group_members WHERE group_id = v_group.id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'already_member';
  END IF;
  IF v_group.join_mode = 'request' THEN
    RAISE EXCEPTION 'join_request_required';
  END IF;

  -- Rol har doim 'member' (sardorlikni faqat asosiy sardor beradi)
  INSERT INTO group_members (group_id, user_id, role)
  VALUES (v_group.id, v_uid, 'member');

  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_group(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.join_group(text) TO authenticated;

-- Yangi ilova: {status: 'joined', group} yoki {status: 'requested', group: {id, name}}
CREATE OR REPLACE FUNCTION public.join_or_request_group(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_group groups;
  v_admin RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND COALESCE(is_banned, false)) THEN
    RAISE EXCEPTION 'banned';
  END IF;
  v_group := _group_by_invite(p_code);
  IF EXISTS (SELECT 1 FROM group_members WHERE group_id = v_group.id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'already_member';
  END IF;

  IF v_group.join_mode = 'open' THEN
    INSERT INTO group_members (group_id, user_id, role) VALUES (v_group.id, v_uid, 'member');
    RETURN jsonb_build_object('status', 'joined', 'group', to_jsonb(v_group));
  END IF;

  -- So'rov allaqachon bor — qayta yubormaymiz
  IF EXISTS (SELECT 1 FROM group_join_requests WHERE group_id = v_group.id AND user_id = v_uid AND status = 'pending') THEN
    RETURN jsonb_build_object('status', 'requested', 'group', jsonb_build_object('id', v_group.id, 'name', v_group.name));
  END IF;
  IF (SELECT count(*) FROM group_join_requests WHERE user_id = v_uid AND created_at > now() - interval '1 day') >= 20
     OR (SELECT count(*) FROM group_join_requests WHERE group_id = v_group.id AND status = 'pending') >= 200 THEN
    RAISE EXCEPTION 'request_limit';
  END IF;

  INSERT INTO group_join_requests (group_id, user_id) VALUES (v_group.id, v_uid);

  FOR v_admin IN
    SELECT user_id FROM group_members WHERE group_id = v_group.id AND is_group_admin(v_group.id, user_id)
  LOOP
    INSERT INTO notifications (user_id, title, body, type, link)
    VALUES (v_admin.user_id, v_group.name, _public_name(v_uid), 'group_join_request', 'groups/' || v_group.id);
  END LOOP;

  RETURN jsonb_build_object('status', 'requested', 'group', jsonb_build_object('id', v_group.id, 'name', v_group.name));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_or_request_group(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.join_or_request_group(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.decide_join_request(p_request_id uuid, p_approve boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req group_join_requests;
  v_name text;
BEGIN
  SELECT * INTO v_req FROM group_join_requests WHERE id = p_request_id FOR UPDATE;
  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'request_not_found';
  END IF;
  IF NOT is_group_admin(v_req.group_id, v_uid) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'not_pending';
  END IF;

  UPDATE group_join_requests
  SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END, decided_by = v_uid, decided_at = now()
  WHERE id = p_request_id;

  SELECT name INTO v_name FROM groups WHERE id = v_req.group_id;
  IF p_approve THEN
    IF NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = v_req.group_id AND user_id = v_req.user_id) THEN
      INSERT INTO group_members (group_id, user_id, role) VALUES (v_req.group_id, v_req.user_id, 'member');
    END IF;
    INSERT INTO notifications (user_id, title, body, type, link)
    VALUES (v_req.user_id, v_name, '', 'group_join_approved', 'groups/' || v_req.group_id);
  ELSE
    INSERT INTO notifications (user_id, title, body, type, link)
    VALUES (v_req.user_id, v_name, '', 'group_join_rejected', 'groups');
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.decide_join_request(uuid, boolean) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.decide_join_request(uuid, boolean) TO authenticated;

-- So'rovchi o'z so'rovini qaytarib oladi
CREATE OR REPLACE FUNCTION public.cancel_join_request(p_group_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM group_join_requests WHERE group_id = p_group_id AND user_id = auth.uid() AND status = 'pending';
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_join_request(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.cancel_join_request(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Ovozsiz rejim
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_group_muted(p_group_id uuid, p_muted boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE group_members SET muted = COALESCE(p_muted, false)
  WHERE group_id = p_group_id AND user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  RETURN COALESCE(p_muted, false);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_group_muted(uuid, boolean) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.set_group_muted(uuid, boolean) TO authenticated;

-- Ovozsiz guruhdan umumiy bildirishnomalar yozilmaydi (shaxsiy natijalar — yoziladi)
CREATE OR REPLACE FUNCTION public._mute_group_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.link LIKE 'groups/%'
     AND NEW.type IN ('group_nudge', 'group_announcement', 'group_challenge', 'group_challenge_goal',
                      'group_challenge_done', 'group_join_request')
     AND EXISTS (
       SELECT 1 FROM group_members
       WHERE group_id = _uuid_or_null(split_part(NEW.link, '/', 2)) AND user_id = NEW.user_id AND muted
     ) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_mute_group_notifications ON notifications;
CREATE TRIGGER trg_mute_group_notifications
  BEFORE INSERT ON notifications
  FOR EACH ROW EXECUTE FUNCTION public._mute_group_notifications();

-- Telegram xabarlari ham ovozsizlarga ketmaydi
CREATE OR REPLACE FUNCTION public.get_group_telegram_recipients(p_group_id uuid, p_exclude_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result json;
BEGIN
  SELECT json_agg(p.telegram_chat_id)
    INTO v_result
  FROM group_members gm
  JOIN profiles p ON p.id = gm.user_id
  WHERE gm.group_id = p_group_id
    AND gm.user_id <> p_exclude_user_id
    AND NOT gm.muted
    AND p.telegram_chat_id IS NOT NULL;
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_group_telegram_recipients(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.get_group_telegram_recipients(uuid, uuid) TO service_role;

COMMIT;
