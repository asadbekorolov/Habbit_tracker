-- ============================================================================
-- 082: Shaxsiy odatlar auditi (docs/habits-audit-2026-12.md)
-- ============================================================================
--   1. Iqtisodiyot: kuniga 20 tadan ortiq belgi mukofotsiz (cheksiz odat
--      yaratib tanga/XP yig'ish yopildi); faol odatlar 50 ta bilan cheklangan
--      (faqat mijozning to'g'ridan-to'g'ri qo'shishi; guruh/to'plam RPC'lari
--      tegmaydi); mijoz odatni butunlay o'chira olmaydi (faqat arxiv) — o'chirish
--      mukofot daftarini kaskad bilan "qaytarmasdan" yo'qotardi.
--   2. Arxivdagi odatni "bajarildi" qilib bo'lmaydi.
--   3. Kunlik vazifalar: "hammasi" faqat faol va o'sha hafta kuniga
--      rejalashtirilgan odatlar bo'yicha; arxivdagi odat belgisi hisoblanmaydi;
--      kechagi belgi o'zgarsa bugungi "ketma-ket" vazifasi ham qayta hisoblanadi.
--   4. Odatlar ro'yxati: faqat egasi, sayt admini va (yopiq profil bo'lmasa)
--      obunachilar ko'radi. Avval har qanday foydalanuvchi hammaning odat
--      nomlarini o'qiy olardi.
--   5. Zanjir muzlatish: oy limiti muzlatilayotgan sana oyi bo'yicha; kecha
--      faqat 09:00 gacha (belgilash bilan bir xil).
--   6. Indeks: habit_logs(user_id, log_date) — har bir belgilashdagi so'rovlar.
--
-- 081 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Kunlik vazifalar va belgilash (047 dan, o'zgarishlar 082 izohli)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._reconcile_daily_missions(p_user_id uuid, p_date date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_habits integer := 0;
  v_completed_count integer := 0;
  v_negative_broken_count integer := 0;
  v_negative_kept_count integer := 0;
  v_has_negative boolean := false;
  v_yesterday_completed boolean := false;
  v_scheduled_done integer := 0;
  v_eligible boolean;
  v_claimed boolean;
  v_quest record;
  v_coins_granted integer := 0;
  v_xp_granted integer := 0;
  v_coins_deducted integer := 0;
  v_xp_deducted integer := 0;
  v_granted jsonb := '[]'::jsonb;
  v_revoked jsonb := '[]'::jsonb;
  v_final_coins integer;
  v_final_score integer;
BEGIN
  -- 082: faqat faol va shu hafta kuniga rejalashtirilgan odatlar ("hammasi"
  -- uchun); arxivdagi odat belgisi hisobga kirmaydi
  SELECT COUNT(*) INTO v_total_habits
  FROM habits
  WHERE user_id = p_user_id AND is_active = true
    AND extract(isodow FROM p_date)::int = ANY (COALESCE(days_of_week, '{1,2,3,4,5,6,7}'));

  SELECT
    COALESCE(COUNT(*) FILTER (WHERE hl.completed = true), 0),
    COALESCE(COUNT(*) FILTER (WHERE h.type = 'negative' AND hl.completed = false), 0),
    COALESCE(COUNT(*) FILTER (WHERE h.type = 'negative' AND hl.completed = true), 0),
    COALESCE(bool_or(h.type = 'negative'), false),
    COALESCE(COUNT(*) FILTER (WHERE hl.completed = true
      AND extract(isodow FROM p_date)::int = ANY (COALESCE(h.days_of_week, '{1,2,3,4,5,6,7}'))), 0)
  INTO v_completed_count, v_negative_broken_count, v_negative_kept_count, v_has_negative, v_scheduled_done
  FROM habit_logs hl
  JOIN habits h ON h.id = hl.habit_id AND h.is_active = true
  WHERE hl.user_id = p_user_id AND hl.log_date = p_date;

  SELECT EXISTS (
    SELECT 1 FROM habit_logs hl
    JOIN habits h ON h.id = hl.habit_id AND h.is_active = true
    WHERE hl.user_id = p_user_id AND hl.log_date = p_date - 1 AND hl.completed = true
  ) INTO v_yesterday_completed;

  FOR v_quest IN
    SELECT * FROM (VALUES
      ('q_complete_3',   5,  5),
      ('q_complete_all', 10, 10),
      ('q_negative_win', 5,  5),
      ('q_consistency',  5,  5)
    ) AS q(quest_id, reward_coins, reward_xp)
  LOOP
    v_eligible := CASE v_quest.quest_id
      WHEN 'q_complete_3'   THEN v_completed_count >= 3
      WHEN 'q_complete_all' THEN v_total_habits > 0 AND v_scheduled_done >= v_total_habits AND v_negative_broken_count = 0
      WHEN 'q_negative_win' THEN v_has_negative AND v_negative_broken_count = 0 AND (v_negative_kept_count > 0 OR v_completed_count > 0)
      WHEN 'q_consistency'  THEN v_completed_count > 0 AND v_yesterday_completed
    END;

    SELECT EXISTS (
      SELECT 1 FROM daily_quest_claims
      WHERE user_id = p_user_id AND quest_date = p_date AND quest_id = v_quest.quest_id
    ) INTO v_claimed;

    IF v_eligible AND NOT v_claimed THEN
      INSERT INTO daily_quest_claims (user_id, quest_id, quest_date)
      VALUES (p_user_id, v_quest.quest_id, p_date)
      ON CONFLICT DO NOTHING;
      v_coins_granted := v_coins_granted + v_quest.reward_coins;
      v_xp_granted := v_xp_granted + v_quest.reward_xp;
      v_granted := v_granted || jsonb_build_object('questId', v_quest.quest_id, 'rewardCoins', v_quest.reward_coins, 'rewardXp', v_quest.reward_xp);
    ELSIF NOT v_eligible AND v_claimed THEN
      DELETE FROM daily_quest_claims
      WHERE user_id = p_user_id AND quest_date = p_date AND quest_id = v_quest.quest_id;
      v_coins_deducted := v_coins_deducted + v_quest.reward_coins;
      v_xp_deducted := v_xp_deducted + v_quest.reward_xp;
      v_revoked := v_revoked || jsonb_build_object('questId', v_quest.quest_id, 'rewardCoins', v_quest.reward_coins, 'rewardXp', v_quest.reward_xp);
    END IF;
  END LOOP;

  -- Vazifa "XP"si avvalgidek score ga yoziladi.
  IF (v_coins_granted - v_coins_deducted) <> 0 OR (v_xp_granted - v_xp_deducted) <> 0 THEN
    PERFORM _apply_balance(p_user_id, v_xp_granted - v_xp_deducted, v_coins_granted - v_coins_deducted, 0);
  END IF;

  SELECT COALESCE(coins, 0), COALESCE(score, 0) INTO v_final_coins, v_final_score
  FROM profiles WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'coins', v_final_coins,
    'score', v_final_score,
    'coinsDelta', v_coins_granted - v_coins_deducted,
    'xpDelta', v_xp_granted - v_xp_deducted,
    'grantedQuests', v_granted,
    'revokedQuests', v_revoked
  );
END;
$$;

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
REVOKE EXECUTE ON FUNCTION public._reconcile_daily_missions(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._set_habit_status(uuid, uuid, date, text, numeric, text) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Odatlar soni va o'chirish
-- ----------------------------------------------------------------------------
-- SECURITY INVOKER: current_user mijozda 'authenticated', SECURITY DEFINER
-- RPC (guruh, to'plam) ichida esa funksiya egasi — ular chegaralanmaydi.
CREATE OR REPLACE FUNCTION public._habit_limit_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND COALESCE(NEW.is_active, true)
     AND (TG_OP = 'INSERT' OR NOT COALESCE(OLD.is_active, true)) THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('habits:' || NEW.user_id::text, 0));
    IF (SELECT count(*) FROM habits WHERE user_id = NEW.user_id AND is_active AND id <> NEW.id) >= 50 THEN
      RAISE EXCEPTION 'habit_limit';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._habit_limit_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_habit_limit_guard ON habits;
CREATE TRIGGER trg_habit_limit_guard
  BEFORE INSERT OR UPDATE OF is_active ON habits
  FOR EACH ROW EXECUTE FUNCTION public._habit_limit_guard();

DROP POLICY IF EXISTS "habits_delete_own" ON habits;
REVOKE DELETE ON habits FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Odatlarni kim ko'radi
-- ----------------------------------------------------------------------------
-- Obunachilar lentasi ("yangi odatlar") ishlashda davom etadi. followers
-- jadvali mahalliy test bazasida bo'lmasligi mumkin.
DROP POLICY IF EXISTS "habits_select" ON habits;
DO $$
BEGIN
  IF to_regclass('public.followers') IS NOT NULL THEN
    EXECUTE $p$CREATE POLICY "habits_select" ON habits FOR SELECT TO authenticated
      USING (
        user_id = (SELECT auth.uid())
        OR (SELECT public.is_site_admin())
        OR EXISTS (
          SELECT 1 FROM followers f JOIN profiles p ON p.id = habits.user_id
          WHERE f.follower_id = (SELECT auth.uid()) AND f.following_id = habits.user_id
            AND NOT COALESCE(p.profile_private, false)
        )
      )$p$;
  ELSE
    EXECUTE $p$CREATE POLICY "habits_select" ON habits FOR SELECT TO authenticated
      USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_site_admin()))$p$;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. Zanjir muzlatish
-- ----------------------------------------------------------------------------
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
  -- Bugun yoki kecha 09:00 gacha — belgilash bilan bir xil oyna
  IF p_date IS NULL OR NOT is_log_date_open(p_date) THEN
    RAISE EXCEPTION 'date_not_allowed';
  END IF;

  PERFORM _lock_user_rewards(v_uid);

  IF EXISTS (SELECT 1 FROM streak_freezes WHERE user_id = v_uid AND freeze_date = p_date) THEN
    RAISE EXCEPTION 'already_frozen';
  END IF;

  -- Limit muzlatilayotgan sana oyi bo'yicha (1-sanada kechani muzlatish
  -- o'tgan oy limitidan hisoblanadi)
  SELECT count(*) INTO v_used
    FROM streak_freezes
   WHERE user_id = v_uid AND freeze_date >= v_month_start
     AND freeze_date < (v_month_start + interval '1 month')::date;

  SELECT count(*) INTO v_extra
    FROM coin_purchases
   WHERE user_id = v_uid AND item_id = 'streak_freeze'
     AND (purchased_at AT TIME ZONE 'Asia/Tashkent')::date >= v_month_start
     AND (purchased_at AT TIME ZONE 'Asia/Tashkent')::date < (v_month_start + interval '1 month')::date;

  v_limit := 2 + v_extra;
  IF v_used >= v_limit THEN
    RAISE EXCEPTION 'no_freezes_left';
  END IF;

  INSERT INTO streak_freezes (user_id, freeze_date) VALUES (v_uid, p_date);

  RETURN jsonb_build_object(
    'freeze_date', p_date,
    'remaining', v_limit - v_used - 1
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.use_streak_freeze(date) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.use_streak_freeze(date) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Indekslar
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS habit_logs_user_date_idx ON habit_logs (user_id, log_date);
CREATE INDEX IF NOT EXISTS habits_user_idx ON habits (user_id);
CREATE INDEX IF NOT EXISTS reward_ledger_user_date_idx ON reward_ledger (user_id, log_date);

COMMIT;
