-- ============================================================================
-- 089 — Bildirishnomalar auditi (docs/notifications-audit-2026-12.md)
--
--   1. Mijoz o'z bildirishnomasida faqat `is_read` ni o'zgartira oladi.
--      Avval butun qator ochiq edi: `pushed_at` ni bo'shatib, `created_at` va
--      matnni o'zgartirib, /api/push orqali o'ziga cheksiz push yubortirish
--      (har biri — server so'rovi va FCM chaqiruvi) mumkin edi.
--   2. Takror va oqimdan himoya (yagona joyda, trigger): izoh yozib-o'chirish,
--      so'rov yuborib-qaytarib olish, rad etib-tasdiqlash, chellenj ochib-o'chirish
--      sikllari qabul qiluvchiga cheksiz bildirishnoma va push yuborardi —
--      chegaralar faqat "tirik" qatorlarni sanagan. Endi bir xil xabar
--      (kim / tur / guruh / matn) belgilangan oraliqda bir marta, bir manbadan
--      (tur + guruh) soatiga ko'pi bilan 20 ta. Qabul qiluvchi ro'yxatni
--      tozalasa ham hisob saqlanadi (alohida jadval).
--      Rad etish xabari takrorga kirmaydi: a'zo qayta topshirib, yana rad
--      etilsa — bilishi kerak; u faqat soatlik chegara bilan cheklanadi.
--   3. Saqlash muddati: 90 kundan eski bildirishnomalar o'chadi (ilova faqat
--      oxirgi 30 tasini ko'rsatadi). Javob kutayotgan Telegram so'rovi qoladi.
--   4. Push qurilmalari: chiqishda token sessiyasiz ham o'chadi (sessiya
--      tugagan / bloklangan holatda avval o'chmasdi — eski foydalanuvchi
--      pushlari qurilmaga kelaverardi); bloklangan hisob qurilmalari o'chadi
--      va qayta ro'yxatdan o'tmaydi.
--   5. "Sizni kuzata boshladi" bildirishnomasi bosilganda kuzatuvchining
--      profili ochiladi (avval o'z profilingiz ochilardi).
--
-- Qayta ishga tushirishga chidamli.
-- ============================================================================

BEGIN;

-- ── 1. Faqat is_read ────────────────────────────────────────────────────────
-- Jonli bazada bu ustunlar bor (009); sinov sxemasi uchun kafolat
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS is_read boolean NOT NULL DEFAULT false;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
REVOKE ALL ON public.notifications FROM anon;
REVOKE INSERT, UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;

-- ── 2 va 3. Takror, oqim, saqlash muddati ───────────────────────────────────
CREATE TABLE IF NOT EXISTS public.notification_dedupe (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type    text NOT NULL,
  key     text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, type, key)
);
ALTER TABLE public.notification_dedupe ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_dedupe FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._notification_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_window interval;
  v_ok boolean;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Bir xil xabar (tur + havola + matn) shu oraliqda bir marta
  v_window := CASE NEW.type
    WHEN 'group_comment'       THEN interval '1 hour'
    WHEN 'group_join_request'  THEN interval '1 day'
    WHEN 'group_challenge'     THEN interval '1 day'
    WHEN 'school_class_joined' THEN interval '1 day'
  END;
  IF v_window IS NOT NULL THEN
    INSERT INTO notification_dedupe (user_id, type, key, sent_at)
    VALUES (NEW.user_id, NEW.type, md5(COALESCE(NEW.link, '') || chr(31) || COALESCE(NEW.body, '')), now())
    ON CONFLICT (user_id, type, key) DO UPDATE
      SET sent_at = now()
      WHERE notification_dedupe.sent_at < now() - v_window
    RETURNING true INTO v_ok;
    IF NOT COALESCE(v_ok, false) THEN
      RETURN NULL;
    END IF;
  END IF;

  -- Bir manbadan (tur + guruh) soatiga ko'pi bilan 20 ta
  IF NEW.type LIKE 'group\_%' AND (
       SELECT count(*) FROM notifications
       WHERE user_id = NEW.user_id AND type = NEW.type AND link IS NOT DISTINCT FROM NEW.link
         AND created_at > now() - interval '1 hour'
     ) >= 20 THEN
    RETURN NULL;
  END IF;

  -- Tozalash: shu foydalanuvchining eski yozuvlari
  DELETE FROM notification_dedupe WHERE user_id = NEW.user_id AND sent_at < now() - interval '2 days';
  DELETE FROM notifications
  WHERE user_id = NEW.user_id AND created_at < now() - interval '90 days' AND type <> 'telegram_request';
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._notification_guard() FROM PUBLIC, anon, authenticated;

-- Nomi bo'yicha trg_mute_group_notifications dan keyin ishlaydi: ovozsiz
-- qilingan xabar hisobga kirmaydi.
DROP TRIGGER IF EXISTS trg_notification_guard ON public.notifications;
CREATE TRIGGER trg_notification_guard
  BEFORE INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public._notification_guard();

-- ── 4. Push qurilmalari ─────────────────────────────────────────────────────
-- Tokenni bilish — qurilmaga egalik: sessiyasiz ham o'chiriladi.
CREATE OR REPLACE FUNCTION public.unregister_push_device(p_token text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM push_devices WHERE token = btrim(COALESCE(p_token, ''));
$$;
REVOKE EXECUTE ON FUNCTION public.unregister_push_device(text) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.unregister_push_device(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.register_push_device(p_token text, p_platform text DEFAULT 'android', p_lang text DEFAULT 'uz')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_token text := btrim(COALESCE(p_token, ''));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND COALESCE(is_banned, false)) THEN
    RAISE EXCEPTION 'banned';
  END IF;
  IF char_length(v_token) NOT BETWEEN 20 AND 4096 OR COALESCE(p_platform, 'android') NOT IN ('android', 'ios') THEN
    RAISE EXCEPTION 'invalid_token';
  END IF;
  INSERT INTO push_devices (token, user_id, platform, lang, updated_at)
  VALUES (v_token, v_uid, COALESCE(p_platform, 'android'),
          CASE WHEN p_lang IN ('uz', 'ru', 'en') THEN p_lang ELSE 'uz' END, now())
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, lang = EXCLUDED.lang, updated_at = now();

  DELETE FROM push_devices
  WHERE user_id = v_uid AND token IN (
    SELECT token FROM push_devices WHERE user_id = v_uid ORDER BY updated_at DESC OFFSET 10
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_push_device(text, text, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.register_push_device(text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public._drop_push_devices_on_ban()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.is_banned, false) AND NOT COALESCE(OLD.is_banned, false) THEN
    DELETE FROM push_devices WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._drop_push_devices_on_ban() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_drop_push_devices_on_ban ON public.profiles;
CREATE TRIGGER trg_drop_push_devices_on_ban
  AFTER UPDATE OF is_banned ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public._drop_push_devices_on_ban();

-- ── 5. Kuzatuvchi profili ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._notify_new_follower()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.follower_id IS NOT NULL AND NEW.following_id IS NOT NULL
     AND NEW.follower_id <> NEW.following_id
     AND _social_notice_due('follow', NEW.follower_id, NEW.following_id) THEN
    INSERT INTO notifications (user_id, title, body, type, link)
    VALUES (NEW.following_id, '', _public_name(NEW.follower_id), 'follow', 'profile:' || NEW.follower_id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._notify_new_follower() FROM PUBLIC, anon, authenticated;

COMMIT;
