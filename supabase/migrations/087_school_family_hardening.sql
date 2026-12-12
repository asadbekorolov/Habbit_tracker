-- ============================================================================
-- 087: Maktab va oila xavfsizligi (docs/school-family-audit-2026-12.md)
-- ============================================================================
--   1. Guruh taklif kodi: noto'g'ri urinishlar saqlanadi, kuniga 20 ta
--      (avval cheksiz — 8 belgili kodni taxmin qilib sinfga kirish, voyaga
--      yetmaganlarning yopiq profillarini ko'rish mumkin edi). Eski
--      join_group ham shu chegarada.
--   2. Ota-ona bog'lanishi farzandning to'liq profilini (ism, bio,
--      Instagram, obunalar, yutuqlar) ochmaydi — faqat sinf natijalari
--      (my_guardian_links / guardian_child_report orqali).
--   3. Ota-ona: 16 yoshgacha bo'lgan ota-ona bo'la olmaydi; farzandlar
--      chegarasi poygasi yopildi (qulf).
--   4. Maktabga sinf ulash: faqat sinf egasi (yordamchi sardor emas);
--      bitta o'qituvchi bir maktabga ko'pi bilan 10 ta sinf (kod bilan
--      maktabni soxta sinflar bilan to'ldirib bo'lmaydi).
--   5. Maktab reytingi: 3 kishidan kam begona sinfning foizi ko'rsatilmaydi
--      (bitta o'quvchining natijasi ochilib qolmasin).
--   6. Yangi jadvallar: ortiqcha standart huquqlar olindi.
--
-- 086 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Guruh taklif kodi urinishlari
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.group_code_attempts (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS group_code_attempts_user_idx ON public.group_code_attempts (user_id, at DESC);
ALTER TABLE public.group_code_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.group_code_attempts FROM PUBLIC, anon, authenticated;

-- Noto'g'ri kod xato emas — holat ('invalid'), shunda urinish saqlanadi.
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
  IF (SELECT count(*) FROM group_code_attempts WHERE user_id = v_uid AND at > now() - interval '1 day') >= 20 THEN
    RAISE EXCEPTION 'too_many_attempts';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM groups WHERE upper(invite_code) = upper(btrim(COALESCE(p_code, '')))) THEN
    INSERT INTO group_code_attempts (user_id) VALUES (v_uid);
    RETURN jsonb_build_object('status', 'invalid');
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

-- Eski yo'l (eski ilova): xuddi shu chegara; noto'g'ri kod — NULL (urinish saqlanadi)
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
  IF (SELECT count(*) FROM group_code_attempts WHERE user_id = v_uid AND at > now() - interval '1 day') >= 20 THEN
    RAISE EXCEPTION 'too_many_attempts';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM groups WHERE upper(invite_code) = upper(btrim(COALESCE(p_code, '')))) THEN
    INSERT INTO group_code_attempts (user_id) VALUES (v_uid);
    RETURN NULL;
  END IF;
  v_group := _group_by_invite(p_code);
  IF EXISTS (SELECT 1 FROM group_members WHERE group_id = v_group.id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'already_member';
  END IF;
  IF v_group.join_mode = 'request' THEN
    RAISE EXCEPTION 'join_request_required';
  END IF;
  IF _group_is_full(v_group.id) THEN
    RAISE EXCEPTION 'group_full';
  END IF;

  INSERT INTO group_members (group_id, user_id, role)
  VALUES (v_group.id, v_uid, 'member');

  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_group(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.join_group(text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Yopiq profilni kim ko'radi — ota-ona bog'lanishisiz
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._can_see_private_profile(p_target uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;
  IF p_target = v_uid OR public.is_site_admin() THEN
    RETURN true;
  END IF;
  IF EXISTS (SELECT 1 FROM group_members a
               JOIN group_members b ON b.group_id = a.group_id
              WHERE a.user_id = v_uid AND b.user_id = p_target) THEN
    RETURN true;
  END IF;
  IF to_regclass('public.followers') IS NOT NULL AND EXISTS (
       SELECT 1 FROM followers f WHERE f.follower_id = p_target AND f.following_id = v_uid) THEN
    RETURN true;
  END IF;
  -- Ota-ona: faqat sinf natijalari (guardian_child_report), profil emas
  RETURN false;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._can_see_private_profile(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public._can_see_private_profile(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Ota-ona kodini qabul qilish
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_guardian_invite(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(COALESCE(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_inv guardian_invites;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF (SELECT count(*) FROM guardian_code_attempts WHERE user_id = v_uid AND at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'too_many_attempts';
  END IF;

  SELECT * INTO v_inv FROM guardian_invites WHERE code = v_code FOR UPDATE;
  IF v_inv.code IS NULL OR v_inv.used_at IS NOT NULL OR v_inv.expires_at <= now() THEN
    INSERT INTO guardian_code_attempts (user_id) VALUES (v_uid);
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  IF v_inv.student_id = v_uid THEN
    RETURN jsonb_build_object('status', 'self');
  END IF;
  -- Ota-ona voyaga yetgan bo'lishi kerak
  IF _is_minor(v_uid) THEN
    RAISE EXCEPTION 'minor_guardian';
  END IF;
  IF EXISTS (SELECT 1 FROM guardian_links WHERE student_id = v_inv.student_id AND guardian_id = v_uid) THEN
    UPDATE guardian_invites SET used_at = now() WHERE code = v_code;
    RETURN jsonb_build_object('status', 'linked', 'student_id', v_inv.student_id);
  END IF;
  -- Bir vaqtda bir nechta kod: chegaralar ketma-ket tekshirilsin
  PERFORM pg_advisory_xact_lock(hashtext('guardian:' || v_uid::text));
  IF (SELECT count(*) FROM guardian_links WHERE student_id = v_inv.student_id) >= 4 THEN
    RAISE EXCEPTION 'guardian_limit';
  END IF;
  IF (SELECT count(*) FROM guardian_links WHERE guardian_id = v_uid) >= 10 THEN
    RAISE EXCEPTION 'children_limit';
  END IF;

  UPDATE guardian_invites SET used_at = now() WHERE code = v_code;
  INSERT INTO guardian_links (student_id, guardian_id) VALUES (v_inv.student_id, v_uid);

  -- O'quvchi biladi: kim ulandi (begona bo'lsa — uzadi)
  INSERT INTO notifications (user_id, title, body, type, link)
  VALUES (v_inv.student_id, 'IDROK', _public_name(v_uid), 'guardian_linked', 'family');

  RETURN jsonb_build_object('status', 'linked', 'student_id', v_inv.student_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.accept_guardian_invite(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.accept_guardian_invite(text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Maktabga sinf ulash
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.attach_class_to_institution(p_group_id uuid, p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(COALESCE(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_group groups;
  v_inst institutions;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  SELECT * INTO v_group FROM groups WHERE id = p_group_id FOR UPDATE;
  -- Faqat sinf egasi (yordamchi sardor emas)
  IF v_group.id IS NULL OR v_group.admin_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF v_group.kind IS DISTINCT FROM 'class' THEN
    RAISE EXCEPTION 'not_class';
  END IF;
  IF (SELECT count(*) FROM institution_code_attempts WHERE user_id = v_uid AND at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'too_many_attempts';
  END IF;

  SELECT * INTO v_inst FROM institutions WHERE code = v_code;
  IF v_inst.id IS NULL THEN
    INSERT INTO institution_code_attempts (user_id) VALUES (v_uid);
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  IF v_group.institution_id = v_inst.id THEN
    RETURN jsonb_build_object('status', 'attached', 'institution', jsonb_build_object('id', v_inst.id, 'name', v_inst.name));
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('institution:' || v_inst.id::text));
  IF (SELECT count(*) FROM groups WHERE institution_id = v_inst.id) >= 200 THEN
    RAISE EXCEPTION 'school_full';
  END IF;
  -- Bitta o'qituvchi maktabni o'z sinflari bilan to'ldirib yubormasin
  IF v_inst.owner_id <> v_uid
     AND (SELECT count(*) FROM groups WHERE institution_id = v_inst.id AND admin_id = v_uid) >= 10 THEN
    RAISE EXCEPTION 'teacher_class_limit';
  END IF;

  UPDATE groups SET institution_id = v_inst.id WHERE id = p_group_id;

  IF v_inst.owner_id <> v_uid THEN
    INSERT INTO notifications (user_id, title, body, type, link)
    VALUES (v_inst.owner_id, v_inst.name, v_group.name, 'school_class_joined', 'school');
  END IF;

  RETURN jsonb_build_object('status', 'attached', 'institution', jsonb_build_object('id', v_inst.id, 'name', v_inst.name));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.attach_class_to_institution(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.attach_class_to_institution(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Maktab reytingi: kichik begona sinflarda foiz yo'q
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.institution_overview(p_id uuid, p_days integer DEFAULT 7)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_inst institutions;
  v_to date := tashkent_today();
  v_from date := tashkent_today() - (LEAST(GREATEST(COALESCE(p_days, 7), 1), 30) - 1);
BEGIN
  SELECT * INTO v_inst FROM institutions WHERE id = p_id;
  IF v_inst.id IS NULL OR NOT (
       v_inst.owner_id = v_uid
       OR EXISTS (SELECT 1 FROM groups g WHERE g.institution_id = p_id AND g.kind = 'class' AND is_group_admin(g.id, v_uid))) THEN
    RAISE EXCEPTION 'not_institution_member';
  END IF;

  RETURN jsonb_build_object(
    'id', v_inst.id,
    'name', v_inst.name,
    'is_owner', v_inst.owner_id = v_uid,
    'code', CASE WHEN v_inst.owner_id = v_uid THEN v_inst.code END,
    'from', v_from,
    'today', v_to,
    'classes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'group_id', x.id,
        'name', x.name,
        'mine', x.mine,
        'members', x.members,
        'hidden', x.hidden,
        'planned', CASE WHEN x.hidden THEN 0 ELSE x.planned END,
        'done', CASE WHEN x.hidden THEN 0 ELSE x.done END,
        'today_planned', CASE WHEN x.hidden THEN 0 ELSE x.today_planned END,
        'today_done', CASE WHEN x.hidden THEN 0 ELSE x.today_done END
      ) ORDER BY x.name)
      FROM (
        SELECT g.id, g.name, is_group_admin(g.id, v_uid) AS mine, c.members, c.planned, c.done,
               c.today_planned, c.today_done,
               (NOT is_group_admin(g.id, v_uid) AND COALESCE(c.members, 0) < 3) AS hidden
          FROM groups g CROSS JOIN LATERAL _class_completion(g.id, v_from, v_to) c
         WHERE g.institution_id = p_id AND g.kind = 'class'
      ) x), '[]'::jsonb)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.institution_overview(uuid, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.institution_overview(uuid, integer) TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. Jadval huquqlari (faqat o'qish, RLS bilan)
-- ----------------------------------------------------------------------------
REVOKE ALL ON public.guardian_links   FROM anon, authenticated;
REVOKE ALL ON public.guardian_invites FROM anon, authenticated;
REVOKE ALL ON public.institutions     FROM anon, authenticated;
GRANT SELECT ON public.guardian_links, public.guardian_invites, public.institutions TO authenticated;

COMMIT;
