-- ============================================================================
-- 086: Xavfsizlik — AI xarajati, to'lov qaytarish (docs/security-audit-2026-12.md)
-- ============================================================================
--   1. AI tahlil: har chaqiruv ai_usage ga yoziladi; 10 daqiqada 1 ta,
--      kuniga 5 ta. Tanga faqat Anthropic tomonidagi xatoda qaytariladi va
--      kuniga ko'pi bilan 2 marta (avval har qanday "noto'g'ri format" /
--      "rad etildi" da qaytarilardi — ataylab buzuq so'rov yuborib, 200
--      tangani qayta-qayta ishlatib Opus'ni tekin ishlatish mumkin edi).
--      Anthropic nosozligida (5xx, vaqt tugadi) chegara qo'llanmaydi;
--      qaytarilmasa NULL — ilova "tangalar qaytarildi" deb aldamaydi.
--   2. Payme: to'langan buyurtmani bekor qilish — tangalar allaqachon
--      sarflangan bo'lsa rad etiladi (coins_spent → -31007), balans
--      manfiyga tushmaydi.
--   3. search_users: tizimga kirmaganlarga yopiq; % va _ belgilar maxsus
--      emas; kamida 2 belgi; yopiq profil faqat to'liq username bilan;
--      bloklanganlar chiqmaydi.
--   4. Admin: amallar admin_audit_log ga yoziladi; admin_grant_balance
--      chegaralangan (±10 000, o'ziga emas); "barcha ma'lumotlarni
--      o'chirish" (reset_all_data) mijozdan yopildi; tekshiruv is_site_admin().
--   5. Eski funksiyalar anonim foydalanuvchiga yopildi (PUBLIC, anon).
--   6. Yutuqlar — yopiq profilniki begonaga ko'rinmaydi; bloklangan
--      foydalanuvchi fikr yubora olmaydi; eski feedback_reports — RLS.
--
-- 085 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. AI tahlil
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_usage (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  refunded_at timestamptz
);
CREATE INDEX IF NOT EXISTS ai_usage_user_time_idx ON public.ai_usage (user_id, created_at DESC);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.spend_coins_for_ai(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c_cost CONSTANT integer := 200;
  v_balance integer;
BEGIN
  PERFORM _lock_user_rewards(p_user_id);

  IF EXISTS (SELECT 1 FROM ai_usage WHERE user_id = p_user_id AND created_at > now() - interval '10 minutes')
     OR (SELECT count(*) FROM ai_usage WHERE user_id = p_user_id AND created_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'rate_limited';
  END IF;

  UPDATE profiles SET coins = coins - c_cost
  WHERE id = p_user_id AND COALESCE(coins, 0) >= c_cost
  RETURNING coins INTO v_balance;
  IF v_balance IS NULL THEN
    RAISE EXCEPTION 'insufficient_coins';
  END IF;

  INSERT INTO ai_usage (user_id) VALUES (p_user_id);
  RETURN v_balance;
END;
$$;

-- Qaytarildimi: NULL — yo'q (chegaradan oshdi), aks holda yangi balans.
-- p_server_error: Anthropic tomonidagi nosozlik (5xx, vaqt tugadi, bo'sh javob)
-- foydalanuvchi qo'zg'atib bo'lmaydigan xato — kunlik 2 ta chegaraga kirmaydi.
DROP FUNCTION IF EXISTS public.refund_coins_for_ai(uuid);
CREATE OR REPLACE FUNCTION public.refund_coins_for_ai(p_user_id uuid, p_server_error boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c_cost CONSTANT integer := 200;
  v_usage bigint;
  v_balance integer;
BEGIN
  PERFORM _lock_user_rewards(p_user_id);

  -- Faqat oxirgi (15 daqiqa ichidagi, qaytarilmagan) chaqiruv
  SELECT id INTO v_usage FROM ai_usage
   WHERE user_id = p_user_id AND refunded_at IS NULL AND created_at > now() - interval '15 minutes'
   ORDER BY created_at DESC LIMIT 1;
  IF v_usage IS NULL THEN
    RETURN NULL;
  END IF;
  -- Foydalanuvchi qo'zg'atishi mumkin bo'lgan xatolar (rad etish, buzuq format) — kuniga 2 marta
  IF NOT COALESCE(p_server_error, false)
     AND (SELECT count(*) FROM ai_usage WHERE user_id = p_user_id AND refunded_at > now() - interval '1 day') >= 2 THEN
    RETURN NULL;
  END IF;

  UPDATE ai_usage SET refunded_at = now() WHERE id = v_usage;
  UPDATE profiles SET coins = COALESCE(coins, 0) + c_cost
  WHERE id = p_user_id
  RETURNING coins INTO v_balance;
  RETURN v_balance;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.spend_coins_for_ai(uuid)  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refund_coins_for_ai(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.spend_coins_for_ai(uuid)  TO service_role;
GRANT  EXECUTE ON FUNCTION public.refund_coins_for_ai(uuid, boolean) TO service_role;

-- ----------------------------------------------------------------------------
-- 2. To'lovni bekor qilish
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_payment(p_txn_id uuid, p_reason integer DEFAULT NULL)
RETURNS TABLE (status text, coins_removed integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t payment_transactions%ROWTYPE;
  v_removed integer := 0;
  v_coins integer;
BEGIN
  SELECT * INTO t FROM payment_transactions WHERE id = p_txn_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'transaction_not_found';
  END IF;
  IF t.status = 'cancelled' THEN
    RETURN QUERY SELECT 'already_cancelled'::text, 0;
    RETURN;
  END IF;

  IF t.status = 'paid' THEN
    PERFORM _lock_user_rewards(t.user_id);
    SELECT COALESCE(coins, 0) INTO v_coins FROM profiles WHERE id = t.user_id;
    -- Tangalar sarflangan (mahsulot berilgan) — qaytarib bo'lmaydi
    IF v_coins IS NOT NULL AND v_coins < t.coins THEN
      RAISE EXCEPTION 'coins_spent';
    END IF;
    PERFORM _apply_balance(t.user_id, 0, -t.coins, 0);
    v_removed := t.coins;
  END IF;

  UPDATE payment_transactions
     SET status = 'cancelled', cancel_time = now(), cancel_reason = p_reason, updated_at = now()
   WHERE id = t.id;

  RETURN QUERY SELECT 'cancelled'::text, v_removed;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_payment(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.cancel_payment(uuid, integer) TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Foydalanuvchi qidiruvi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_users(p_query text, p_exclude_id uuid DEFAULT NULL)
RETURNS TABLE(
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  avatar_color text,
  score integer,
  is_private boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_q   text := lower(btrim(COALESCE(p_query, '')));
  v_pat text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  v_q := ltrim(v_q, '@');
  IF char_length(v_q) < 2 THEN
    RETURN;
  END IF;
  v_pat := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    CASE WHEN COALESCE(p.profile_private, false) THEN NULL ELSE p.display_name END,
    CASE WHEN COALESCE(p.profile_private, false) THEN NULL ELSE p.avatar_url END,
    p.avatar_color,
    COALESCE(p.score, 0)::integer,
    COALESCE(p.profile_private, false)
  FROM profiles p
  WHERE p.id <> COALESCE(p_exclude_id, '00000000-0000-0000-0000-000000000000'::uuid)
    AND NOT COALESCE(p.is_banned, false)
    AND (
      (NOT COALESCE(p.profile_private, false)
        AND (p.username ILIKE v_pat ESCAPE '\' OR p.display_name ILIKE v_pat ESCAPE '\'))
      -- Yopiq profil: faqat aniq username yoki u ko'ra oladigan odam (guruhdosh, ...)
      OR (COALESCE(p.profile_private, false)
        AND (lower(p.username) = v_q OR (p.username ILIKE v_pat ESCAPE '\' AND public._can_see_private_profile(p.id))))
    )
  ORDER BY p.score DESC NULLS LAST
  LIMIT 8;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.search_users(text, uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.search_users(text, uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Admin amallari
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id         bigserial PRIMARY KEY,
  actor_id   uuid,
  action     text NOT NULL,
  target_id  uuid,
  payload    jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_log_time_idx ON public.admin_audit_log (created_at DESC);
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_audit_log TO authenticated;
DROP POLICY IF EXISTS "admin_audit_log_select_admin" ON public.admin_audit_log;
CREATE POLICY "admin_audit_log_select_admin" ON public.admin_audit_log FOR SELECT TO authenticated
  USING (public.is_site_admin());

CREATE OR REPLACE FUNCTION public.admin_grant_balance(p_user_id uuid, p_coins_delta integer, p_score_delta integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_site_admin() THEN
    RAISE EXCEPTION 'Faqat sayt admini bu amalni bajara oladi';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'admin_self_grant';
  END IF;
  IF abs(COALESCE(p_coins_delta, 0)) > 10000 OR abs(COALESCE(p_score_delta, 0)) > 10000 THEN
    RAISE EXCEPTION 'admin_grant_too_large';
  END IF;

  PERFORM _lock_user_rewards(p_user_id);
  UPDATE profiles
  SET coins = GREATEST(0, COALESCE(coins, 0) + COALESCE(p_coins_delta, 0)),
      score = GREATEST(0, COALESCE(score, 0) + COALESCE(p_score_delta, 0))
  WHERE id = p_user_id;

  INSERT INTO admin_audit_log (actor_id, action, target_id, payload)
  VALUES (auth.uid(), 'grant_balance', p_user_id,
          jsonb_build_object('coins', COALESCE(p_coins_delta, 0), 'score', COALESCE(p_score_delta, 0)));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_grant_balance(uuid, integer, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.admin_grant_balance(uuid, integer, integer) TO authenticated;

-- Boshqa admin amallarini jurnalga yozish (funksiyalarni qayta yozmasdan):
-- profiles.is_banned va notifications 'admin_broadcast' o'zgarishlari trigger bilan
CREATE OR REPLACE FUNCTION public._audit_ban_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_banned IS DISTINCT FROM OLD.is_banned THEN
    INSERT INTO admin_audit_log (actor_id, action, target_id, payload)
    VALUES (auth.uid(), CASE WHEN NEW.is_banned THEN 'ban' ELSE 'unban' END, NEW.id, NULL);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_audit_ban_change ON public.profiles;
CREATE TRIGGER trg_audit_ban_change
  AFTER UPDATE OF is_banned ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public._audit_ban_change();

-- "Barcha ma'lumotlarni o'chirish" — bir bosishda butun bazani o'chiradi;
-- admin sessiyasi o'g'irlansa tiklab bo'lmaydi. Faqat service_role (SQL editor).
DO $$
BEGIN
  IF to_regprocedure('public.reset_all_data()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.reset_all_data() FROM PUBLIC, anon, authenticated;
    GRANT  EXECUTE ON FUNCTION public.reset_all_data() TO service_role;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. Eski funksiyalar: anonimga yopiq (ichida auth.uid() tekshiriladi)
-- ----------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname IN ('toggle_user_ban', 'send_global_notification', 'admin_delete_group',
                         'get_inactive_groups', 'get_admin_monitoring_stats', 'get_admin_users_efficiency',
                         'get_analytics_summary', 'get_admin_analytics_dashboard', 'buy_star',
                         'check_and_unlock_achievements', 'delete_group', 'set_group_member_role',
                         'transfer_group_ownership', 'leave_group', 'delete_own_account',
                         'touch_last_seen', 'unlink_telegram_bot')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', r.sig);
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 6. Yutuqlar, bloklanganlar, eski feedback_reports
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.achievements') IS NOT NULL THEN
    DROP POLICY IF EXISTS "achievements_select_all" ON public.achievements;
    DROP POLICY IF EXISTS "achievements_select_visible" ON public.achievements;
    CREATE POLICY "achievements_select_visible" ON public.achievements FOR SELECT TO authenticated
      USING (user_id = auth.uid() OR public._can_see_profile(user_id));
  END IF;
  IF to_regclass('public.feedback_reports') IS NOT NULL THEN
    ALTER TABLE public.feedback_reports ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON public.feedback_reports FROM anon;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public._feedback_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM profiles WHERE id = NEW.user_id AND COALESCE(is_banned, false)) THEN
    RAISE EXCEPTION 'banned';
  END IF;
  IF (SELECT count(*) FROM user_feedback
       WHERE user_id = NEW.user_id AND created_at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'feedback_rate_limited';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
