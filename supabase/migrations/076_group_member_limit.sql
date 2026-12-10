-- ============================================================================
-- 076: A'zolar limiti — G14 (docs/groups-vision-2026-12.md, F5)
-- ============================================================================
--   * Bepul guruh — 30 a'zo (sardor bilan). Asosiy sardorda Star faol
--     bo'lsa — 200. Ilovadagi src/utils/groupLimit.ts bilan bir xil.
--   * Cheklov group_members BEFORE INSERT trigger'ida — barcha yo'llar
--     (kod bilan qo'shilish, so'rovni tasdiqlash, eski join_group) bir joyda:
--     'group_full'. Guruh qatori qulflanadi — bir vaqtda qo'shilganda oshmaydi.
--   * Limitdan oshib ketgan guruh (Star tugagan) — hech kim chiqarilmaydi,
--     faqat yangi a'zo qo'shilmaydi.
--   * join_or_request_group to'la guruhda {status: 'full'} qaytaradi va
--     sardorga kuniga bir marta 'group_full' xabarini yuboradi.
--
-- 075 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public._group_member_limit(p_group_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN COALESCE(p.has_star, false) AND p.star_expires_at > now() THEN 200 ELSE 30 END
  FROM groups g LEFT JOIN profiles p ON p.id = g.admin_id
  WHERE g.id = p_group_id
$$;
REVOKE EXECUTE ON FUNCTION public._group_member_limit(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._group_is_full(p_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (SELECT count(*) FROM group_members WHERE group_id = p_group_id) >= COALESCE(_group_member_limit(p_group_id), 30)
$$;
REVOKE EXECUTE ON FUNCTION public._group_is_full(uuid) FROM PUBLIC, anon, authenticated;

-- A'zolar uchun: {count, limit, star} — sardor sozlamalarida ko'rsatiladi
CREATE OR REPLACE FUNCTION public.group_capacity(p_group_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit int;
BEGIN
  IF NOT is_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  v_limit := _group_member_limit(p_group_id);
  RETURN jsonb_build_object(
    'count', (SELECT count(*) FROM group_members WHERE group_id = p_group_id),
    'limit', v_limit,
    'star', v_limit > 30
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.group_capacity(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.group_capacity(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public._enforce_group_member_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Bir vaqtdagi qo'shilishlar navbatga turadi
  PERFORM 1 FROM groups WHERE id = NEW.group_id FOR UPDATE;
  IF _group_is_full(NEW.group_id) THEN
    RAISE EXCEPTION 'group_full';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._enforce_group_member_limit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_group_member_limit ON group_members;
CREATE TRIGGER trg_group_member_limit
  BEFORE INSERT ON group_members
  FOR EACH ROW EXECUTE FUNCTION public._enforce_group_member_limit();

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

  -- To'la guruh (076): xato emas — holat; sardorga kuniga bir marta xabar
  IF _group_is_full(v_group.id) THEN
    IF NOT EXISTS (
      SELECT 1 FROM notifications
      WHERE user_id = v_group.admin_id AND type = 'group_full' AND link = 'groups/' || v_group.id
        AND created_at > now() - interval '1 day'
    ) THEN
      INSERT INTO notifications (user_id, title, body, type, link)
      VALUES (v_group.admin_id, v_group.name, _group_member_limit(v_group.id)::text, 'group_full', 'groups/' || v_group.id);
    END IF;
    RETURN jsonb_build_object('status', 'full', 'group', jsonb_build_object('id', v_group.id, 'name', v_group.name));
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

COMMIT;
