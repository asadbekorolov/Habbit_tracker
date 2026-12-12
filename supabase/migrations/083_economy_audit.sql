-- ============================================================================
-- 083: Iqtisod auditi (docs/economy-audit-2026-12.md)
-- ============================================================================
--   1. Taklif (referal): taklif qilgan odamga +100 endi darhol emas, taklif
--      qilingan do'st 3 xil kunda odat bajargach beriladi. Akkaunt o'chirilsa
--      ham yozuv qoladi (kunlik chegara aylanib o'tilmasin).
--   2. Ishlamaydigan do'kon mahsulotlari: "Zanjir qutqaruvchi" (streak_repair)
--      va xp_booster sotuvdan olinadi, sotib olganlarga tanga qaytariladi.
--      "Oltin qalqon (3 kun)" (shield_gold_3d) endi 3 ta muzlatish beradi.
--   3. Odat belgilashdan kunlik tanga byudjeti — 60 (XP/ball o'zgarmaydi).
--   4. Reyting: faqat faol odatlar belgilari, kuniga ko'pi bilan faol odatlar soni.
--   5. Guruh haftalik sovrini: bir hafta ichida ko'pi bilan 2 guruhdan tanga;
--      bloklangan g'olibga tanga yo'q.
--   6. Pullik avatar ranglari faqat sotib olinganda.
--   7. Eski reyting RPC'lari (get_leaderboard, get_user_rank_efficiency)
--      anonim foydalanuvchiga yopildi.
--
-- 082 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Taklif
-- ----------------------------------------------------------------------------
ALTER TABLE public.referral_rewards ADD COLUMN IF NOT EXISTS referrer_pending integer NOT NULL DEFAULT 0;
ALTER TABLE public.referral_rewards ALTER COLUMN referred_id DROP NOT NULL;
DO $$
DECLARE v_con text;
BEGIN
  SELECT conname INTO v_con FROM pg_constraint
   WHERE conrelid = 'public.referral_rewards'::regclass AND contype = 'f'
     AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = 'public.referral_rewards'::regclass AND attname = 'referred_id')]::smallint[];
  IF v_con IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.referral_rewards DROP CONSTRAINT %I', v_con);
  END IF;
  ALTER TABLE public.referral_rewards
    ADD CONSTRAINT referral_rewards_referred_fk FOREIGN KEY (referred_id)
    REFERENCES public.profiles(id) ON DELETE SET NULL;
END $$;

CREATE OR REPLACE FUNCTION public.apply_referral_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c_referrer_bonus CONSTANT integer := 100;
  c_referred_bonus CONSTANT integer := 50;
  c_window         CONSTANT interval := interval '48 hours';
  c_daily_cap      CONSTANT integer := 10;
  v_uid            uuid := auth.uid();
  v_code           text := upper(btrim(COALESCE(p_code, '')));
  v_referrer       uuid;
  v_me             record;
  v_ref            record;
  v_pending        integer := c_referrer_bonus;
  v_balance        integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF v_code !~ '^[A-Z0-9]{6,8}$' THEN
    RAISE EXCEPTION 'invalid_code';
  END IF;

  SELECT id INTO v_referrer FROM profiles WHERE referral_code = v_code;
  IF v_referrer IS NULL THEN
    RAISE EXCEPTION 'invalid_code';
  END IF;
  IF v_referrer = v_uid THEN
    RAISE EXCEPTION 'self_referral';
  END IF;

  PERFORM _lock_user_rewards(LEAST(v_uid, v_referrer));
  PERFORM _lock_user_rewards(GREATEST(v_uid, v_referrer));

  SELECT id, referred_by, created_at, is_banned INTO v_me FROM profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile_not_found';
  END IF;
  IF COALESCE(v_me.is_banned, false) THEN
    RAISE EXCEPTION 'banned';
  END IF;
  IF v_me.referred_by IS NOT NULL OR EXISTS (SELECT 1 FROM referral_rewards WHERE referred_id = v_uid) THEN
    RAISE EXCEPTION 'already_referred';
  END IF;
  IF v_me.created_at < now() - c_window THEN
    RAISE EXCEPTION 'referral_window_closed';
  END IF;

  SELECT id, referred_by, is_banned INTO v_ref FROM profiles WHERE id = v_referrer FOR UPDATE;
  IF COALESCE(v_ref.is_banned, false) THEN
    RAISE EXCEPTION 'invalid_code';
  END IF;
  IF v_ref.referred_by = v_uid THEN
    RAISE EXCEPTION 'mutual_referral';
  END IF;

  -- Kunlik chegara: o'chirilgan akkauntlarning yozuvlari ham sanaladi
  IF (SELECT count(*) FROM referral_rewards
      WHERE referrer_id = v_referrer AND (referrer_coins > 0 OR referrer_pending > 0)
        AND created_at > now() - interval '1 day') >= c_daily_cap THEN
    v_pending := 0;
  END IF;

  UPDATE profiles
     SET referred_by = v_referrer,
         coins = COALESCE(coins, 0) + c_referred_bonus
   WHERE id = v_uid
  RETURNING coins INTO v_balance;

  INSERT INTO referral_rewards (referrer_id, referred_id, referrer_coins, referrer_pending, referred_coins)
  VALUES (v_referrer, v_uid, 0, v_pending, c_referred_bonus);

  INSERT INTO notifications (user_id, title, body, type, link)
  VALUES (
    v_referrer,
    'Yangi do''st qo''shildi',
    CASE WHEN v_pending > 0
      THEN 'Do''stingiz taklif kodingiz orqali qo''shildi! U 3 kun odat bajarsa sizga +' || v_pending || ' tanga'
      ELSE 'Do''stingiz taklif kodingiz orqali qo''shildi. Bugungi taklif mukofotlari chegarasiga yetdingiz.'
    END,
    'referral',
    'profile:' || v_uid::text
  );

  RETURN jsonb_build_object('ok', true, 'bonus', c_referred_bonus, 'coins', v_balance);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.apply_referral_code(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.apply_referral_code(text) TO authenticated;

-- Taklif qilingan foydalanuvchi 3 xil kunda odat bajargach — taklif qilganga to'lov
CREATE OR REPLACE FUNCTION public._pay_pending_referral(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row record;
BEGIN
  SELECT id, referrer_id, referrer_pending INTO v_row
    FROM referral_rewards
   WHERE referred_id = p_user_id AND referrer_pending > 0
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF (SELECT count(DISTINCT log_date) FROM habit_logs
       WHERE user_id = p_user_id AND completed) < 3 THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_row.referrer_id AND COALESCE(is_banned, false)) THEN
    RETURN;
  END IF;

  -- Tartib: chaqiruvchi (taklif qilingan) qulfi allaqachon olingan; taklif
  -- qilganniki — balans o'zgarishidan oldin
  PERFORM _lock_user_rewards(v_row.referrer_id);
  UPDATE referral_rewards
     SET referrer_coins = referrer_pending, referrer_pending = 0
   WHERE id = v_row.id;
  PERFORM _apply_balance(v_row.referrer_id, 0, v_row.referrer_pending, 0);

  INSERT INTO notifications (user_id, title, body, type, link)
  VALUES (v_row.referrer_id, 'Taklif mukofoti',
          'Do''stingiz 3 kun odat bajardi! +' || v_row.referrer_pending || ' tanga', 'referral',
          'profile:' || p_user_id::text);
END;
$$;
REVOKE EXECUTE ON FUNCTION public._pay_pending_referral(uuid) FROM PUBLIC, anon, authenticated;

-- "Ishlangan tanga" — to'langan; kutilayotgani alohida
CREATE OR REPLACE FUNCTION public.get_my_referral_info()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_me   record;
  v_code text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT referral_code, referred_by, created_at INTO v_me FROM profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile_not_found';
  END IF;

  v_code := v_me.referral_code;
  IF v_code IS NULL THEN
    v_code := _generate_referral_code();
    UPDATE profiles SET referral_code = v_code WHERE id = v_uid AND referral_code IS NULL;
    SELECT referral_code INTO v_code FROM profiles WHERE id = v_uid;
  END IF;

  RETURN jsonb_build_object(
    'code', v_code,
    'can_apply', v_me.referred_by IS NULL
                 AND NOT EXISTS (SELECT 1 FROM referral_rewards WHERE referred_id = v_uid)
                 AND v_me.created_at >= now() - interval '48 hours',
    'apply_until', v_me.created_at + interval '48 hours',
    'invited_count', (SELECT count(*)::integer FROM referral_rewards WHERE referrer_id = v_uid),
    'earned_coins', (SELECT COALESCE(sum(referrer_coins), 0)::integer FROM referral_rewards WHERE referrer_id = v_uid),
    'pending_coins', (SELECT COALESCE(sum(referrer_pending), 0)::integer FROM referral_rewards WHERE referrer_id = v_uid)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_referral_info() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_my_referral_info() TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Do'kon: ishlamaydigan mahsulotlar
-- ----------------------------------------------------------------------------
ALTER TABLE public.coin_purchases ADD COLUMN IF NOT EXISTS refunded_at timestamptz;
UPDATE public.shop_items SET active = false WHERE id IN ('streak_repair', 'xp_booster');

DO $$
DECLARE r record; v_price integer;
BEGIN
  FOR r IN
    SELECT cp.id, cp.user_id, cp.item_id FROM coin_purchases cp
     WHERE cp.item_id IN ('streak_repair', 'xp_booster') AND cp.refunded_at IS NULL
  LOOP
    SELECT price INTO v_price FROM shop_items WHERE id = r.item_id;
    PERFORM _lock_user_rewards(r.user_id);
    PERFORM _apply_balance(r.user_id, 0, COALESCE(v_price, 0), 0);
    UPDATE coin_purchases SET refunded_at = now() WHERE id = r.id;
  END LOOP;
END $$;

-- Muzlatish: oyiga 2 bepul + do'kondan "Zanjir qalqoni" (1) va "Oltin qalqon" (3)
CREATE OR REPLACE FUNCTION public.use_streak_freeze(p_date date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_month_start date := date_trunc('month', p_date)::date;
  v_used integer;
  v_extra integer;
  v_limit integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF p_date IS NULL OR NOT is_log_date_open(p_date) THEN
    RAISE EXCEPTION 'date_not_allowed';
  END IF;

  PERFORM _lock_user_rewards(v_uid);

  IF EXISTS (SELECT 1 FROM streak_freezes WHERE user_id = v_uid AND freeze_date = p_date) THEN
    RAISE EXCEPTION 'already_frozen';
  END IF;

  SELECT count(*) INTO v_used
    FROM streak_freezes
   WHERE user_id = v_uid AND freeze_date >= v_month_start
     AND freeze_date < (v_month_start + interval '1 month')::date;

  SELECT COALESCE(sum(CASE item_id WHEN 'shield_gold_3d' THEN 3 ELSE 1 END), 0) INTO v_extra
    FROM coin_purchases
   WHERE user_id = v_uid AND item_id IN ('streak_freeze', 'shield_gold_3d')
     AND (purchased_at AT TIME ZONE 'Asia/Tashkent')::date >= v_month_start
     AND (purchased_at AT TIME ZONE 'Asia/Tashkent')::date < (v_month_start + interval '1 month')::date;

  v_limit := 2 + v_extra;
  IF v_used >= v_limit THEN
    RAISE EXCEPTION 'no_freezes_left';
  END IF;

  INSERT INTO streak_freezes (user_id, freeze_date) VALUES (v_uid, p_date);

  RETURN jsonb_build_object('freeze_date', p_date, 'remaining', v_limit - v_used - 1);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.use_streak_freeze(date) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.use_streak_freeze(date) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Belgilash (082 dan; 083: kunlik tanga byudjeti, taklif to'lovi)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._set_habit_status(
  p_user_id uuid,
  p_habit_id uuid,
  p_date date,
  p_status text,
  p_value numeric DEFAULT 1,
  p_source text DEFAULT 'app'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type text;
  v_ledger_id uuid;
  v_ledger_active boolean;
  v_ledger_score integer;
  v_ledger_coins integer;
  v_ledger_xp integer;
  v_score integer := 1;
  v_coins integer;
  v_xp integer;
  v_value numeric := LEAST(GREATEST(COALESCE(p_value, 1), 0), 100000);
  v_recon jsonb;
  v_profile record;
  v_active boolean;
  v_paid_today integer;
  v_coins_today integer;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('done', 'fail', 'neutral') THEN
    RAISE EXCEPTION 'invalid_status';
  END IF;

  SELECT type, COALESCE(is_active, true) INTO v_type, v_active FROM habits WHERE id = p_habit_id AND user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'habit_not_found';
  END IF;
  -- 082: arxivdagi odatni "bajarildi" qilib bo'lmaydi (olib tashlash mumkin —
  -- berilgan mukofot qaytadi)
  IF p_status = 'done' AND NOT v_active THEN
    RAISE EXCEPTION 'habit_archived';
  END IF;

  PERFORM _lock_user_rewards(p_user_id);

  -- 1) Log holati
  IF p_status = 'neutral' THEN
    DELETE FROM habit_logs
    WHERE habit_id = p_habit_id AND user_id = p_user_id AND log_date = p_date;
  ELSE
    INSERT INTO habit_logs (habit_id, user_id, log_date, completed, value)
    VALUES (p_habit_id, p_user_id, p_date, p_status = 'done', v_value)
    ON CONFLICT (habit_id, user_id, log_date)
    DO UPDATE SET completed = EXCLUDED.completed, value = EXCLUDED.value;
  END IF;

  -- 2) Mukofot (server belgilagan miqdorlar)
  IF v_type = 'negative' THEN
    v_coins := 10; v_xp := 15;
  ELSE
    v_coins := 1;  v_xp := 5;
  END IF;

  SELECT id, active, score_awarded, coins_awarded, xp_awarded
    INTO v_ledger_id, v_ledger_active, v_ledger_score, v_ledger_coins, v_ledger_xp
  FROM reward_ledger
  WHERE user_id = p_user_id AND habit_id = p_habit_id AND log_date = p_date
  FOR UPDATE;

  -- 082: kuniga mukofotli belgilar soni cheklangan (cheksiz odat yaratib
  -- tanga yig'ish yopiladi). Belgi baribir yoziladi, faqat mukofot 0.
  IF p_status = 'done' AND (v_ledger_id IS NULL OR NOT v_ledger_active) THEN
    SELECT count(*) INTO v_paid_today
    FROM reward_ledger
    WHERE user_id = p_user_id AND log_date = p_date AND active AND habit_id <> p_habit_id
      AND (coins_awarded > 0 OR xp_awarded > 0 OR score_awarded > 0);
    IF v_paid_today >= 20 THEN
      v_score := 0; v_coins := 0; v_xp := 0;
    END IF;
    -- 083: kunlik tanga byudjeti (60) — 20 ta "salbiy" odat bilan kuniga
    -- 200 tanga yig'ish yopiladi; XP va ball o'zgarmaydi
    SELECT COALESCE(sum(coins_awarded), 0) INTO v_coins_today
    FROM reward_ledger
    WHERE user_id = p_user_id AND log_date = p_date AND active AND habit_id <> p_habit_id;
    v_coins := LEAST(v_coins, GREATEST(0, 60 - v_coins_today));
  END IF;

  IF p_status = 'done' THEN
    IF v_ledger_id IS NULL THEN
      INSERT INTO reward_ledger (user_id, habit_id, log_date, score_awarded, coins_awarded, xp_awarded, active, source)
      VALUES (p_user_id, p_habit_id, p_date, v_score, v_coins, v_xp, true, p_source);
      PERFORM _apply_balance(p_user_id, v_score, v_coins, v_xp);
    ELSIF NOT v_ledger_active THEN
      UPDATE reward_ledger
      SET active = true, score_awarded = v_score, coins_awarded = v_coins, xp_awarded = v_xp,
          source = p_source, updated_at = now()
      WHERE id = v_ledger_id;
      PERFORM _apply_balance(p_user_id, v_score, v_coins, v_xp);
    END IF;
  ELSIF v_ledger_id IS NOT NULL AND v_ledger_active THEN
    -- Belgi olib tashlandi yoki "bajarilmadi" -> berilgan mukofot qaytariladi.
    UPDATE reward_ledger SET active = false, updated_at = now() WHERE id = v_ledger_id;
    PERFORM _apply_balance(p_user_id, -v_ledger_score, -v_ledger_coins, -v_ledger_xp);
  END IF;

  -- 083: taklif mukofoti taklif qilingan do'st 3 kun faol bo'lgach beriladi
  IF p_status = 'done' THEN
    PERFORM _pay_pending_referral(p_user_id);
  END IF;

  -- 3) Kunlik vazifalar ("ketma-ket" vazifasi ertangi kunga ham bog'liq)
  v_recon := _reconcile_daily_missions(p_user_id, p_date);
  IF p_date < tashkent_today() THEN
    PERFORM _reconcile_daily_missions(p_user_id, p_date + 1);
  END IF;

  SELECT COALESCE(coins, 0) AS coins, COALESCE(score, 0) AS score,
         COALESCE(total_xp, 0) AS total_xp, COALESCE(current_level, 1) AS current_level
    INTO v_profile
  FROM profiles WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'status', p_status,
    'coins', v_profile.coins,
    'score', v_profile.score,
    'total_xp', v_profile.total_xp,
    'level', v_profile.current_level,
    'reconciliation', v_recon
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public._set_habit_status(uuid, uuid, date, text, numeric, text) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Guruh haftalik sovrini
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_group_week(p_group_id uuid)
RETURNS TABLE(user_id uuid, display_name text, score integer, reward integer, already_settled boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- O'tgan (tugagan) hafta, Dushanba-Yakshanba, Toshkent vaqti
  v_week_start date := (date_trunc('week', tashkent_today())::date - 7);
  v_week_end date := v_week_start + 6;
  v_existing_id uuid;
  v_winner_id uuid;
  v_winner_score integer;
  v_reward integer := 20;
BEGIN
  IF NOT is_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Siz bu guruh a''zosi emassiz';
  END IF;

  SELECT gw.id INTO v_existing_id FROM group_weekly_winners gw
    WHERE gw.group_id = p_group_id AND gw.week_start = v_week_start;

  IF v_existing_id IS NOT NULL THEN
    RETURN QUERY
      SELECT gw.user_id, p.display_name, gw.score, gw.reward, true
      FROM group_weekly_winners gw JOIN profiles p ON p.id = gw.user_id
      WHERE gw.id = v_existing_id;
    RETURN;
  END IF;

  -- Yolg'iz (yoki 2 kishilik) guruh har hafta o'ziga sovrin bermasin
  IF (SELECT COUNT(*) FROM group_members gm
      WHERE gm.group_id = p_group_id AND NOT _is_class_observer(p_group_id, gm.user_id)) < 3 THEN
    RETURN;
  END IF;

  SELECT hl.user_id,
         SUM(LEAST(100, ROUND((hl.reps::numeric / COALESCE(NULLIF(mg.current_target, 0), 1)) * 100)))::integer AS total_score
  INTO v_winner_id, v_winner_score
  FROM group_habit_logs hl
  JOIN group_members gm ON gm.group_id = hl.group_id AND gm.user_id = hl.user_id
  -- 079: bitta maqsad (takror qatorlar ballni ko'paytirmasin), nolga bo'linmasin
  LEFT JOIN (
    SELECT g.group_habit_id, g.user_id, max(g.current_target) AS current_target
    FROM member_goals g GROUP BY g.group_habit_id, g.user_id
  ) mg ON mg.group_habit_id = hl.group_habit_id AND mg.user_id = hl.user_id
  WHERE hl.group_id = p_group_id
    AND NOT _is_class_observer(p_group_id, hl.user_id)
    AND hl.completed = true
    AND hl.approval_status IN ('approved', 'auto')
    AND hl.log_date BETWEEN v_week_start AND v_week_end
  GROUP BY hl.user_id
  ORDER BY total_score DESC, COUNT(*) DESC, MIN(hl.created_at) ASC
  LIMIT 1;

  IF v_winner_id IS NULL OR COALESCE(v_winner_score, 0) <= 0 THEN
    RETURN;
  END IF;

  -- 083: ko'p guruh ochib sovrin yig'ish yopiladi — bir hafta ichida
  -- ko'pi bilan 2 guruhdan tanga; bloklangan g'olibga tanga yo'q
  PERFORM _lock_user_rewards(v_winner_id);
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_winner_id AND COALESCE(is_banned, false))
     OR (SELECT count(*) FROM group_weekly_winners gw2
          WHERE gw2.user_id = v_winner_id AND gw2.week_start = v_week_start AND gw2.reward > 0) >= 2 THEN
    v_reward := 0;
  END IF;

  INSERT INTO group_weekly_winners(group_id, week_start, user_id, score, reward)
    VALUES (p_group_id, v_week_start, v_winner_id, v_winner_score, v_reward)
  ON CONFLICT (group_id, week_start) DO NOTHING;
  IF NOT FOUND THEN
    -- Parallel chaqiruv allaqachon hisoblab bo'ldi
    RETURN QUERY
      SELECT gw.user_id, p.display_name, gw.score, gw.reward, true
      FROM group_weekly_winners gw JOIN profiles p ON p.id = gw.user_id
      WHERE gw.group_id = p_group_id AND gw.week_start = v_week_start;
    RETURN;
  END IF;

  IF v_reward > 0 THEN
    PERFORM _apply_balance(v_winner_id, 0, v_reward, 0);
  END IF;

  RETURN QUERY
    SELECT p.id, p.display_name, v_winner_score, v_reward, false
    FROM profiles p WHERE p.id = v_winner_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.settle_group_week(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.settle_group_week(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. Pullik avatar ranglari
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._guard_premium_avatar_color()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_item text := CASE NEW.avatar_color
    WHEN 'linear-gradient(135deg, #FB923C 0%, #EC4899 50%, #A855F7 100%)' THEN 'avatar_color_sunset'
    WHEN 'linear-gradient(135deg, #4C1D95 0%, #7C3AED 50%, #06B6D4 100%)' THEN 'avatar_color_galaxy'
    WHEN 'linear-gradient(135deg, #0891B2 0%, #0369A1 50%, #1E3A8A 100%)' THEN 'avatar_color_ocean'
  END;
BEGIN
  -- Faqat mijozning bevosita yozuvi (SECURITY INVOKER: RPC ichida — funksiya egasi)
  IF v_item IS NOT NULL AND current_user IN ('authenticated', 'anon')
     AND (TG_OP = 'INSERT' OR NEW.avatar_color IS DISTINCT FROM OLD.avatar_color)
     AND NOT EXISTS (SELECT 1 FROM coin_purchases WHERE user_id = NEW.id AND item_id = v_item) THEN
    RAISE EXCEPTION 'avatar_color_locked';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_premium_avatar_color ON public.profiles;
CREATE TRIGGER trg_guard_premium_avatar_color
  BEFORE INSERT OR UPDATE OF avatar_color ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public._guard_premium_avatar_color();

-- ----------------------------------------------------------------------------
-- 7. Eski reyting RPC'lari
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.get_leaderboard()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.get_leaderboard() FROM PUBLIC, anon;
  END IF;
  IF to_regprocedure('public.get_user_rank_efficiency(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.get_user_rank_efficiency(uuid) FROM PUBLIC, anon;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. Reyting (056 dan; 083: faqat faol odatlar)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._leaderboard_rows(p_period text)
RETURNS TABLE (
  id uuid,
  username text,
  display_label text,
  avatar_url text,
  avatar_color text,
  active_frame text,
  username_glow boolean,
  score integer,
  efficiency_pct integer,
  completed_count integer,
  is_private boolean,
  has_star boolean,
  rank bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_today date := tashkent_today();
  v_period_days integer;
BEGIN
  v_period_days := CASE p_period
    WHEN 'daily'   THEN 1
    WHEN 'monthly' THEN 30
    WHEN '6months' THEN 182
    WHEN 'yearly'  THEN 365
    WHEN 'all'     THEN NULL
    ELSE -1
  END;
  IF v_period_days = -1 THEN
    RAISE EXCEPTION 'invalid_period';
  END IF;

  RETURN QUERY
    WITH users AS (
      SELECT p.*,
             GREATEST(1, (v_today - (p.created_at AT TIME ZONE 'Asia/Tashkent')::date) + 1) AS age_days
      FROM profiles p
      WHERE NOT COALESCE(p.is_banned, false)
    ),
    window_days AS (
      SELECT u.id AS user_id,
             CASE WHEN v_period_days IS NULL THEN u.age_days
                  ELSE LEAST(v_period_days, u.age_days) END AS days
      FROM users u
    ),
    habit_counts AS (
      SELECT h.user_id, COUNT(*) AS active_habits
      FROM habits h
      WHERE h.is_active = true
      GROUP BY h.user_id
    ),
    completions AS (
      -- 083: faqat faol odatlar (arxivga qo'yilgan odatlar belgilari bilan
      -- reytingni ko'tarish yopiladi)
      SELECT hl.user_id, COUNT(*) AS done
      FROM habit_logs hl
      JOIN habits h ON h.id = hl.habit_id AND h.is_active = true
      JOIN window_days wd ON wd.user_id = hl.user_id
      WHERE hl.completed = true
        AND hl.log_date >  v_today - wd.days
        AND hl.log_date <= v_today
      GROUP BY hl.user_id
    ),
    frame_status AS (
      SELECT u.id AS user_id,
             CASE WHEN u.active_frame IS NOT NULL AND EXISTS (
                    SELECT 1 FROM coin_purchases c
                    WHERE c.user_id = u.id AND c.item_id = u.active_frame AND c.expires_at > now()
                  ) THEN u.active_frame ELSE NULL END AS effective_frame,
             (COALESCE(u.username_glow, false) AND EXISTS (
                    SELECT 1 FROM coin_purchases c
                    WHERE c.user_id = u.id AND c.item_id = 'username_glow' AND c.expires_at > now()
                  )) AS effective_glow
      FROM users u
    ),
    scored AS (
      SELECT
        u.*,
        fs.effective_frame,
        fs.effective_glow,
        COALESCE(c.done, 0)::integer AS done,
        LEAST(100, ROUND((COALESCE(c.done, 0)::numeric / (hc.active_habits * wd.days)) * 100))::integer AS eff
      FROM users u
      JOIN window_days wd ON wd.user_id = u.id
      JOIN habit_counts hc ON hc.user_id = u.id AND hc.active_habits > 0
      LEFT JOIN completions c ON c.user_id = u.id
      JOIN frame_status fs ON fs.user_id = u.id
    )
    SELECT
      s.id,
      s.username,
      CASE
        WHEN COALESCE(s.profile_private, false) THEN s.username
        WHEN s.display_name IS NULL OR btrim(s.display_name) = '' THEN s.username
        WHEN split_part(btrim(s.display_name), ' ', 2) = '' THEN split_part(btrim(s.display_name), ' ', 1)
        ELSE split_part(btrim(s.display_name), ' ', 1) || ' ' || left(split_part(btrim(s.display_name), ' ', 2), 1) || '.'
      END,
      CASE WHEN COALESCE(s.profile_private, false) THEN NULL ELSE s.avatar_url END,
      s.avatar_color,
      s.effective_frame,
      s.effective_glow,
      COALESCE(s.score, 0)::integer,
      s.eff,
      s.done,
      COALESCE(s.profile_private, false),
      COALESCE(s.has_star AND s.star_expires_at > now(), false),
      ROW_NUMBER() OVER (ORDER BY s.eff DESC, s.done DESC, COALESCE(s.score, 0) DESC, s.id)
    FROM scored s;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._leaderboard_rows(text) FROM PUBLIC, anon, authenticated;

COMMIT;
