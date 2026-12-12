-- ============================================================================
-- 081: Texnik qarzlar — bildirishnomalar
-- ============================================================================
--   1. Obuna ("follow") va Telegram aloqa so'rovi xabarlari endi serverda
--      yoziladi: body'da faqat ism, matnni qabul qiluvchining ilovasi o'z
--      tilida yig'adi (title = '' — yangi format belgisi). Avval yuboruvchi
--      telefoni o'zbekcha tayyor matn yozardi va uni soxtalashtirish mumkin edi.
--      Bir juftlik uchun kuniga bitta xabar (obuna/bekor qilib spam yo'q).
--   2. E'lon: tozalab qayta yozish 10 daqiqalik chegarani chetlab o'tardi —
--      endi oxirgi xabar vaqti alohida ustunda (announcement_notified_at).
--   3. Musobaqa "yakunlandi" xabari: kechagi kun uchun belgilar ertalab 09:00
--      gacha qabul qilinadi — yakun shu vaqtdan keyin e'lon qilinadi.
--
-- 080 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Obuna va aloqa so'rovi
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS social_notice_log (
  kind text NOT NULL,
  from_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  to_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, from_id, to_id)
);
ALTER TABLE social_notice_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON social_notice_log FROM anon, authenticated;

-- true — xabar yuborish mumkin (va vaqt yangilanadi); false — 24 soat ichida yuborilgan
CREATE OR REPLACE FUNCTION public._social_notice_due(p_kind text, p_from uuid, p_to uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ok boolean;
BEGIN
  INSERT INTO social_notice_log (kind, from_id, to_id, sent_at)
  VALUES (p_kind, p_from, p_to, now())
  ON CONFLICT (kind, from_id, to_id) DO UPDATE
    SET sent_at = now()
    WHERE social_notice_log.sent_at < now() - interval '1 day'
  RETURNING true INTO v_ok;
  RETURN COALESCE(v_ok, false);
END;
$$;
REVOKE EXECUTE ON FUNCTION public._social_notice_due(text, uuid, uuid) FROM PUBLIC, anon, authenticated;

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
    VALUES (NEW.following_id, '', _public_name(NEW.follower_id), 'follow', 'profile');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._notify_new_follower() FROM PUBLIC, anon, authenticated;
-- followers jadvali mahalliy test bazasida bo'lmasligi mumkin
DO $$
BEGIN
  IF to_regclass('public.followers') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_notify_new_follower ON followers';
    EXECUTE 'CREATE TRIGGER trg_notify_new_follower AFTER INSERT ON followers
             FOR EACH ROW EXECUTE FUNCTION public._notify_new_follower()';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.send_contact_request(p_to uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_username text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF p_to IS NULL OR p_to = v_uid THEN RAISE EXCEPTION 'invalid_target'; END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_to) THEN RAISE EXCEPTION 'invalid_target'; END IF;
  IF NOT _social_notice_due('contact_request', v_uid, p_to) THEN
    RETURN jsonb_build_object('status', 'already_sent');
  END IF;
  SELECT NULLIF(btrim(username), '') INTO v_username FROM profiles WHERE id = v_uid;
  INSERT INTO notifications (user_id, title, body, type, link)
  VALUES (p_to, '', _public_name(v_uid) || CASE WHEN v_username IS NOT NULL THEN ' (@' || v_username || ')' ELSE '' END,
          'contact_request', NULL);
  RETURN jsonb_build_object('status', 'sent');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.send_contact_request(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.send_contact_request(uuid) TO authenticated;

-- Mijoz endi bildirishnoma yozmaydi: obunani trigger, aloqa so'rovini RPC
-- yozadi (aloqa so'rovini ilova hech qachon to'g'ridan-to'g'ri yozmagan).
-- Eski ilova obuna xabarini yozolmaydi — xato jim, xabarni trigger yozadi.
DROP POLICY IF EXISTS notifications_insert_client ON notifications;

-- ----------------------------------------------------------------------------
-- 2. E'lon xabari — 10 daqiqada bir martadan ko'p emas
-- ----------------------------------------------------------------------------
ALTER TABLE groups ADD COLUMN IF NOT EXISTS announcement_notified_at timestamptz;

CREATE OR REPLACE FUNCTION public.set_group_announcement(p_group_id uuid, p_text text)
RETURNS groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text text := NULLIF(btrim(COALESCE(p_text, '')), '');
  v_prev_notified timestamptz;
  v_group groups;
BEGIN
  SELECT announcement_notified_at INTO v_prev_notified FROM groups WHERE id = p_group_id FOR UPDATE;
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

  -- Imlo tuzatish yoki tozalab qayta yozish hammani qayta bezovta qilmaydi
  IF v_text IS NOT NULL AND (v_prev_notified IS NULL OR v_prev_notified < now() - interval '10 minutes') THEN
    INSERT INTO notifications (user_id, title, body, type, link)
    SELECT gm.user_id, v_group.name, left(v_text, 200), 'group_announcement', 'groups/' || p_group_id
    FROM group_members gm
    WHERE gm.group_id = p_group_id AND gm.user_id <> auth.uid();
    UPDATE groups SET announcement_notified_at = now() WHERE id = p_group_id
    RETURNING * INTO v_group;
  END IF;

  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_group_announcement(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.set_group_announcement(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Musobaqa yakuni — kechagi belgilar uchun 09:00 gacha kutish
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_group_challenges(p_group_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := tashkent_today();
  -- Shu sanagacha (shu kun ham) tugagan musobaqa yopiladi: 09:00 dan keyin —
  -- kecha ham, undan oldin — faqat o'tgan kunlar (kecha hali yozilyapti)
  v_closed_until date := CASE
    WHEN (now() AT TIME ZONE 'Asia/Tashkent')::time >= time '09:00' THEN tashkent_today() - 1
    ELSE tashkent_today() - 2 END;
  v_group_name text;
  v_row group_challenges;
BEGIN
  IF NOT is_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  SELECT name INTO v_group_name FROM groups WHERE id = p_group_id;

  FOR v_row IN
    UPDATE group_challenges c
    SET goal_reached_at = now()
    WHERE c.group_id = p_group_id
      AND c.kind = 'team'
      AND c.goal_reached_at IS NULL
      AND c.start_date <= v_today
      AND _challenge_total(c) >= c.target
    RETURNING c.*
  LOOP
    INSERT INTO notifications (user_id, title, body, type, link)
    SELECT gm.user_id, v_group_name, v_row.title, 'group_challenge_goal', 'groups/' || p_group_id
    FROM group_members gm WHERE gm.group_id = p_group_id;
  END LOOP;

  FOR v_row IN
    UPDATE group_challenges c
    SET finished_at = now()
    WHERE c.group_id = p_group_id
      AND c.finished_at IS NULL
      AND c.end_date <= v_closed_until
    RETURNING c.*
  LOOP
    INSERT INTO notifications (user_id, title, body, type, link)
    SELECT gm.user_id, v_group_name, v_row.title, 'group_challenge_done', 'groups/' || p_group_id
    FROM group_members gm WHERE gm.group_id = p_group_id;
  END LOOP;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.settle_group_challenges(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.settle_group_challenges(uuid) TO authenticated;

COMMIT;
