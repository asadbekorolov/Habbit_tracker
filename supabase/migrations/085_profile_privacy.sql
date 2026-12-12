-- ============================================================================
-- 085: Profil va ijtimoiy maxfiylik (docs/profile-social-audit-2026-12.md)
-- ============================================================================
--   1. Yopiq profillar (va 16 yoshgacha — har doim yopiq) begonalarga
--      ko'rinmaydi: profiles_select avval USING (true) edi — har kim
--      to'liq ism, rasm, bio va Instagram'ni o'qiy olardi. Endi yopiq profil
--      qatorini faqat: o'zi, sayt admini, umumiy guruh a'zolari, ota-ona
--      bog'lanishi va o'zi obuna bo'lgan odamlar ko'radi.
--   2. Obunalar: yopiq profil kimga obuna / kim obuna — begonaga ko'rinmaydi;
--      foydalanuvchi o'z obunachisini olib tashlay oladi.
--   3. get_telegram_contact: yopiq profil va 16 yoshgacha — Telegram nomi
--      faqat tasdiqlangan so'rov bilan (yoshlarga umuman yo'q).
--   4. 16 yoshgacha foydalanuvchi tug'ilgan sanasini o'chirib/o'zgartirib
--      profilni ocha olmaydi; Telegram ham yopiq bo'ladi.
--   5. avatar_url — faqat o'z "avatars" papkasi yoki Google rasmi (begona
--      manzil orqali ko'ruvchilarni kuzatish yopiladi).
--   6. "avatars" ombori: 2 MB, faqat rasm, faqat o'z papkasiga yozish.
--   7. Ism uzunligi; fikr-mulohaza — kuniga 10 ta.
--
-- 084 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Yopiq profilni kim ko'radi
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
  -- Ixtiyoriy jadvallar (eski/sinov bazasida bo'lmasligi mumkin)
  IF to_regclass('public.followers') IS NOT NULL AND EXISTS (
       SELECT 1 FROM followers f WHERE f.follower_id = p_target AND f.following_id = v_uid) THEN
    RETURN true;
  END IF;
  IF to_regclass('public.guardian_links') IS NOT NULL AND EXISTS (
       SELECT 1 FROM guardian_links g
        WHERE (g.student_id = p_target AND g.guardian_id = v_uid)
           OR (g.guardian_id = p_target AND g.student_id = v_uid)) THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._can_see_private_profile(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public._can_see_private_profile(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public._can_see_profile(p_target uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT NOT COALESCE((SELECT profile_private FROM profiles WHERE id = p_target), false)
      OR public._can_see_private_profile(p_target);
$$;
REVOKE EXECUTE ON FUNCTION public._can_see_profile(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public._can_see_profile(uuid) TO authenticated;

CREATE INDEX IF NOT EXISTS group_members_user_idx ON public.group_members (user_id);

DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated
  USING (NOT COALESCE(profile_private, false) OR public._can_see_private_profile(id));

-- Yopiq profil kartasi: begona ko'ra oladigan minimal (reyting/guruhdan bosilganda)
CREATE OR REPLACE FUNCTION public.get_profile_card(p_user_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE
    (SELECT jsonb_build_object('id', id, 'username', username, 'avatar_color', avatar_color,
                               'active_frame', active_frame, 'profile_private', COALESCE(profile_private, false))
       FROM profiles WHERE id = p_user_id AND NOT COALESCE(is_banned, false))
  END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_profile_card(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_profile_card(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Obunalar
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.followers') IS NULL THEN
    RETURN;
  END IF;
  CREATE INDEX IF NOT EXISTS followers_follower_idx  ON public.followers (follower_id);
  CREATE INDEX IF NOT EXISTS followers_following_idx ON public.followers (following_id);
  DROP POLICY IF EXISTS "followers_select" ON public.followers;
  CREATE POLICY "followers_select" ON public.followers FOR SELECT TO authenticated
    USING (follower_id = auth.uid() OR following_id = auth.uid()
           OR (public._can_see_profile(follower_id) AND public._can_see_profile(following_id)));
  DROP POLICY IF EXISTS "followers_remove_follower" ON public.followers;
  CREATE POLICY "followers_remove_follower" ON public.followers FOR DELETE TO authenticated
    USING (following_id = auth.uid());
END $$;

-- ----------------------------------------------------------------------------
-- 3. Telegram aloqasi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_telegram_contact(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_username text;
  v_tg_private boolean;
  v_profile_private boolean;
  v_visible boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT telegram_username, COALESCE(telegram_private, false), COALESCE(profile_private, false)
    INTO v_username, v_tg_private, v_profile_private
  FROM profiles WHERE id = p_user_id;

  IF v_uid = p_user_id THEN
    v_visible := true;
  ELSIF _is_minor(p_user_id) OR _is_minor(v_uid) THEN
    -- 16 yoshgacha: Telegram orqali bevosita aloqa yo'q
    v_visible := false;
  ELSE
    v_visible := (NOT v_tg_private AND NOT v_profile_private)
      OR EXISTS (
        SELECT 1 FROM telegram_requests
        WHERE requester_id = v_uid AND target_id = p_user_id AND status = 'approved');
  END IF;

  RETURN jsonb_build_object(
    'has_telegram', v_username IS NOT NULL AND v_username <> '',
    'username', CASE WHEN v_visible THEN v_username ELSE NULL END
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_telegram_contact(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_telegram_contact(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. 16 yoshgacha: profil yopiq qoladi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._minor_profile_private()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Mijoz o'zi tug'ilgan sanani o'chirib/kattalashtirib profilni ocholmaydi
  -- (xato kiritilgan bo'lsa — admin tuzatadi)
  IF TG_OP = 'UPDATE' AND current_user IN ('authenticated', 'anon')
     AND _is_minor_by(OLD.birth_date, OLD.birth_year)
     AND NOT _is_minor_by(NEW.birth_date, NEW.birth_year)
     AND NOT public.is_site_admin() THEN
    NEW.birth_date := OLD.birth_date;
    NEW.birth_year := OLD.birth_year;
  END IF;
  IF _is_minor_by(NEW.birth_date, NEW.birth_year) THEN
    NEW.profile_private := true;
    NEW.telegram_private := true;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_minor_profile_private ON public.profiles;
CREATE TRIGGER trg_minor_profile_private
  BEFORE INSERT OR UPDATE OF birth_date, birth_year, profile_private, telegram_private ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public._minor_profile_private();

UPDATE public.profiles SET telegram_private = true
 WHERE NOT COALESCE(telegram_private, false) AND _is_minor_by(birth_date, birth_year);

-- ----------------------------------------------------------------------------
-- 5. avatar_url
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._guard_avatar_url()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND NEW.avatar_url IS NOT NULL AND btrim(NEW.avatar_url) <> ''
     AND (TG_OP = 'INSERT' OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url)
     AND NEW.avatar_url !~ ('^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/avatars/' || NEW.id::text || '/[A-Za-z0-9._-]+$')
     AND NEW.avatar_url !~ '^https://lh[0-9]\.googleusercontent\.com/[A-Za-z0-9/_=.-]+$' THEN
    RAISE EXCEPTION 'avatar_url_not_allowed';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_avatar_url ON public.profiles;
CREATE TRIGGER trg_guard_avatar_url
  BEFORE INSERT OR UPDATE OF avatar_url ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public._guard_avatar_url();

-- ----------------------------------------------------------------------------
-- 6. "avatars" ombori (lokal test bazasida storage yo'q — shartli)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'storage' AND tablename = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
    ON CONFLICT (id) DO UPDATE
      SET public = true, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

    -- Eski keng siyosatlar (legacy setup) — nomlari noma'lum bo'lishi mumkin:
    -- avatars uchun INSERT/UPDATE/DELETE siyosatlarini qayta yozamiz
    EXECUTE 'DROP POLICY IF EXISTS "Avatar images are publicly accessible." ON storage.objects';
    EXECUTE 'DROP POLICY IF EXISTS "Anyone can upload an avatar." ON storage.objects';
    EXECUTE 'DROP POLICY IF EXISTS "Users can upload avatars" ON storage.objects';
    EXECUTE 'DROP POLICY IF EXISTS "avatars_insert_own" ON storage.objects';
    EXECUTE $p$CREATE POLICY "avatars_insert_own" ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)$p$;
    EXECUTE 'DROP POLICY IF EXISTS "avatars_update_own" ON storage.objects';
    EXECUTE $p$CREATE POLICY "avatars_update_own" ON storage.objects FOR UPDATE TO authenticated
      USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
      WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)$p$;
    EXECUTE 'DROP POLICY IF EXISTS "avatars_delete_own" ON storage.objects';
    EXECUTE $p$CREATE POLICY "avatars_delete_own" ON storage.objects FOR DELETE TO authenticated
      USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)$p$;
    -- Ro'yxat (list) — faqat o'z papkasi (akkaunt o'chirishda tozalash uchun);
    -- ochiq URL'lar siyosatsiz ham ishlaydi
    EXECUTE 'DROP POLICY IF EXISTS "avatars_select_own" ON storage.objects';
    EXECUTE $p$CREATE POLICY "avatars_select_own" ON storage.objects FOR SELECT TO authenticated
      USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)$p$;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 7. Uzunliklar va fikr-mulohaza chegarasi
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_display_name_len;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_display_name_len
  CHECK (display_name IS NULL OR char_length(display_name) <= 60) NOT VALID;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_full_name_len;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_full_name_len
  CHECK (full_name IS NULL OR char_length(full_name) <= 60) NOT VALID;

CREATE OR REPLACE FUNCTION public._feedback_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (SELECT count(*) FROM user_feedback
       WHERE user_id = NEW.user_id AND created_at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'feedback_rate_limited';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_feedback_rate_limit ON public.user_feedback;
CREATE TRIGGER trg_feedback_rate_limit
  BEFORE INSERT ON public.user_feedback
  FOR EACH ROW EXECUTE FUNCTION public._feedback_rate_limit();

COMMIT;
