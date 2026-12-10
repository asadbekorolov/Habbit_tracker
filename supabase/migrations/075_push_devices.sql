-- ============================================================================
-- 075: Android push (FCM) — G13 (docs/groups-vision-2026-12.md, A6)
-- ============================================================================
--   * push_devices: foydalanuvchi qurilmalarining FCM tokenlari (+ til —
--     xabar matni shu tilda yig'iladi). Faqat egasi ko'radi; yozish RPC orqali.
--   * Yangi guruh bildirishnomasi (type 'group_%') yozilganda pg_net orqali
--     Vercel'dagi /api/push chaqiriladi — u FCM'ga yuboradi.
--     Faqat ishonchli kod (SECURITY DEFINER RPC) yozgan bildirishnomalar
--     push bo'ladi: mijoz to'g'ridan-to'g'ri yozgani (RLS insert) — yo'q.
--     Ovozsiz guruh bildirishnomalari 072-trigger'da allaqachon tushib qoladi.
--   * /api/push faqat id oladi va bildirishnomani bir marta (pushed_at),
--     10 daqiqa ichida yuboradi — sir kalit kerak emas.
--
-- 074 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- pg_net bo'lmasa (lokal test) — trigger jim o'tadi.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
  END IF;
END $$;

BEGIN;

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS pushed_at timestamptz;

CREATE TABLE IF NOT EXISTS push_devices (
  token text PRIMARY KEY CHECK (char_length(token) BETWEEN 20 AND 4096),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  platform text NOT NULL DEFAULT 'android' CHECK (platform IN ('android', 'ios')),
  lang text NOT NULL DEFAULT 'uz' CHECK (lang IN ('uz', 'ru', 'en')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_devices_user_idx ON push_devices (user_id);

ALTER TABLE push_devices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS push_devices_select_own ON push_devices;
CREATE POLICY push_devices_select_own ON push_devices FOR SELECT USING (user_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON push_devices FROM anon, authenticated;

-- Token bitta qurilmaga tegishli: boshqa akkaunt bilan kirilsa — o'tkaziladi.
-- Bir foydalanuvchida 10 tadan ortiq qurilma bo'lsa — eskilari o'chadi.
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

-- Chiqishda: faqat o'zining tokeni o'chadi
CREATE OR REPLACE FUNCTION public.unregister_push_device(p_token text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM push_devices WHERE token = p_token AND user_id = auth.uid();
$$;
REVOKE EXECUTE ON FUNCTION public.unregister_push_device(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.unregister_push_device(text) TO authenticated;

-- Push manzili (Vercel). Domen o'zgarsa — shu funksiyani qayta yarating.
CREATE OR REPLACE FUNCTION public._push_endpoint()
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$ SELECT 'https://habit-tracker-asadbek.vercel.app/api/push'::text $$;
REVOKE EXECUTE ON FUNCTION public._push_endpoint() FROM PUBLIC, anon, authenticated;

-- ATAYLAB SECURITY DEFINER emas: current_user chaqiruvchini ko'rsatadi —
-- RPC ichidan (definer) bo'lsa egasi, mijozning o'z yozuvi bo'lsa 'authenticated'.
CREATE OR REPLACE FUNCTION public._push_on_notification()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Mijozning to'g'ridan-to'g'ri yozuvi (RLS insert) — push emas (spam himoyasi)
  IF current_user IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF NEW.type NOT LIKE 'group\_%' OR NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM push_devices WHERE user_id = NEW.user_id) THEN
    RETURN NEW;
  END IF;
  IF to_regnamespace('net') IS NULL THEN
    RETURN NEW;
  END IF;
  BEGIN
    EXECUTE 'SELECT net.http_post(url := $1, body := $2, headers := $3)'
      USING _push_endpoint(), jsonb_build_object('id', NEW.id), '{"Content-Type": "application/json"}'::jsonb;
  EXCEPTION WHEN OTHERS THEN
    -- Push yuborilmasa ham bildirishnoma qoladi
    RAISE WARNING 'push skipped: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._push_on_notification() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_push_on_notification ON notifications;
CREATE TRIGGER trg_push_on_notification
  AFTER INSERT ON notifications
  FOR EACH ROW EXECUTE FUNCTION public._push_on_notification();

COMMIT;
