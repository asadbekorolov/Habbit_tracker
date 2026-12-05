-- ============================================================================
-- 065: Guruh boshqaruvi oqimlari (tekshiruv G2, docs/groups-audit-2026-12.md)
-- ============================================================================
-- Qisqacha:
--   * Co-admin boshqa co-adminni chiqara olmaydi — buni faqat asosiy sardor
--     qiladi. Chiqarilayotgan odam a'zo bo'lmasa — 'not_member'.
--   * Telegram guruh havolasi set_group_telegram_link RPC orqali: sardor va
--     co-admin saqlay oladi (avval co-admin "saqlandi" ko'rardi, lekin RLS
--     0 qatorni yangilardi). Faqat t.me / telegram.me havolasi yoki @nom.
--   * groups jadvaliga to'g'ridan-to'g'ri UPDATE yopildi (mijoz faqat RPC).
--
-- 064 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. A'zoni chiqarish
-- ----------------------------------------------------------------------------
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
END;
$$;
REVOKE EXECUTE ON FUNCTION public.kick_member(uuid, uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.kick_member(uuid, uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Telegram guruh havolasi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_group_telegram_link(p_group_id uuid, p_link text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link text := NULLIF(btrim(COALESCE(p_link, '')), '');
BEGIN
  IF NOT EXISTS (SELECT 1 FROM groups WHERE id = p_group_id) THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;

  IF v_link IS NOT NULL THEN
    IF length(v_link) > 200 OR NOT (
         v_link ~* '^(https?://)?(t\.me|telegram\.me)/[A-Za-z0-9_+/-]+$'
      OR v_link ~ '^@[A-Za-z0-9_]{4,64}$'
    ) THEN
      RAISE EXCEPTION 'invalid_link';
    END IF;
  END IF;

  UPDATE groups SET telegram_link = v_link WHERE id = p_group_id;
  RETURN v_link;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_group_telegram_link(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.set_group_telegram_link(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. groups ga to'g'ridan-to'g'ri yozish yopiq (yaratish — create_group,
--    egalik — transfer_group_ownership, havola — set_group_telegram_link)
-- ----------------------------------------------------------------------------
REVOKE UPDATE ON groups FROM anon, authenticated;

COMMIT;
