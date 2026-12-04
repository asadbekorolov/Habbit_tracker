-- ============================================================================
-- 062: Personaj kuchlari (jang uchun poydevor) va soatlik skillar
-- ============================================================================
--   Kuchlar: strength (Kuch), speed (Tezlik), stamina (Chidamlilik), will (Iroda).
--   * Asosiy kuch — faqat odatlardan: oxirgi 30 kunda bajarilgan odatlar soni
--     (odat nomidan turi aniqlanadi — _habit_stat_kind; mijozdagi nusxa:
--     src/utils/characterStats.ts, tests/characterStats.test.ts solishtiradi).
--     Odat to'xtasa, kuch asta-sekin kamayadi (30 kunlik oyna).
--       asosiy = 10 + floor(daraja / 2) + floor(4 * sqrt(bajarilganlar))
--   * Kiyim bonusi — wearable_items.stat_bonus (faqat kiyilganlari).
--   * Skillar — tangaga, soatlik (skill_items). Bitta kuchga faol skillar
--     bonusi jami 15 dan oshmaydi ('skill_cap') — tangani pulga olish mumkin,
--     janglarni pul hal qilmasin.
--   * Hisob faqat serverda: _character_stats(uid) — kelajakdagi janglar shu
--     funksiyadan foydalanadi; mijozga get_character_stats() (o'zi uchun).
-- Qayta ishga tushirish xavfsiz.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Odat -> kuch turi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._habit_stat_kind(p_name text, p_type text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_type = 'negative' THEN 'will'
    WHEN n ~ '(yugur|qadam|yurish|walk|run|jog|velosiped|bike|cardio|kardio|бег|пробеж)' THEN 'speed'
    WHEN n ~ '(erta turish|uyg''on|morning|ertalab)' THEN 'speed'
    WHEN n ~ '(mashq|sport|gym|zal|turnik|otjim|adjim|push|workout|fitnes|fitness|suzish|futbol|boks|kurash|трениров|спорт|отжим)' THEN 'strength'
    WHEN n ~ '(uyqu|uxla|sleep|suv|water|ovqat|vitamin|meva|salomat|health|dam olish|сон|вода)' THEN 'stamina'
    ELSE 'will'
  END
  FROM (SELECT lower(translate(COALESCE(p_name, ''), '‘’ʻʼ`', '''''''''''')) AS n) s;
$$;
REVOKE EXECUTE ON FUNCTION public._habit_stat_kind(text, text) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Kiyim bonuslari
-- ----------------------------------------------------------------------------
ALTER TABLE public.wearable_items ADD COLUMN IF NOT EXISTS stat_bonus jsonb NOT NULL DEFAULT '{}'::jsonb;

UPDATE public.wearable_items SET stat_bonus = v.b FROM (VALUES
  ('head_cap',        '{"will": 1}'::jsonb),
  ('head_glasses',    '{"speed": 1}'::jsonb),
  ('head_headphones', '{"will": 2}'::jsonb),
  ('top_tshirt',      '{"stamina": 1}'::jsonb),
  ('top_singlet',     '{"speed": 2}'::jsonb),
  ('top_hoodie',      '{"stamina": 2, "strength": 1}'::jsonb),
  ('bottom_shorts',   '{"speed": 1}'::jsonb),
  ('bottom_joggers',  '{"stamina": 2}'::jsonb),
  ('shoes_basic',     '{"speed": 1}'::jsonb),
  ('shoes_neon',      '{"speed": 3}'::jsonb)
) AS v(id, b)
WHERE wearable_items.id = v.id;

-- ----------------------------------------------------------------------------
-- 3. Skillar katalogi va xaridlar
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skill_items (
  id         text PRIMARY KEY,
  stat       text NOT NULL CHECK (stat IN ('strength', 'speed', 'stamina', 'will')),
  bonus      integer NOT NULL CHECK (bonus BETWEEN 1 AND 15),
  hours      integer NOT NULL CHECK (hours BETWEEN 1 AND 24),
  price      integer NOT NULL CHECK (price > 0),
  sort_order integer NOT NULL DEFAULT 0,
  active     boolean NOT NULL DEFAULT true
);

ALTER TABLE public.skill_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS skill_items_read ON public.skill_items;
CREATE POLICY skill_items_read ON public.skill_items FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.skill_items FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.skill_items TO authenticated;

INSERT INTO public.skill_items (id, stat, bonus, hours, price, sort_order) VALUES
  ('skill_strength_1h',  'strength', 5,  1, 30,  1),
  ('skill_strength_3h',  'strength', 5,  3, 75,  2),
  ('skill_strength_pro', 'strength', 10, 1, 80,  3),
  ('skill_speed_1h',     'speed',    5,  1, 30,  1),
  ('skill_speed_3h',     'speed',    5,  3, 75,  2),
  ('skill_speed_pro',    'speed',    10, 1, 80,  3),
  ('skill_stamina_1h',   'stamina',  5,  1, 30,  1),
  ('skill_stamina_3h',   'stamina',  5,  3, 75,  2),
  ('skill_stamina_pro',  'stamina',  10, 1, 80,  3),
  ('skill_will_1h',      'will',     5,  1, 30,  1),
  ('skill_will_3h',      'will',     5,  3, 75,  2),
  ('skill_will_pro',     'will',     10, 1, 80,  3)
ON CONFLICT (id) DO UPDATE SET
  stat = EXCLUDED.stat, bonus = EXCLUDED.bonus, hours = EXCLUDED.hours,
  price = EXCLUDED.price, sort_order = EXCLUDED.sort_order;

CREATE TABLE IF NOT EXISTS public.user_skills (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  skill_id    text NOT NULL REFERENCES public.skill_items(id),
  stat        text NOT NULL,
  bonus       integer NOT NULL,
  price_paid  integer NOT NULL,
  started_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS user_skills_user_exp_idx ON public.user_skills (user_id, expires_at DESC);

ALTER TABLE public.user_skills ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_skills_own ON public.user_skills;
CREATE POLICY user_skills_own ON public.user_skills FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.user_skills FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_skills TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Kuchlar hisobi (faqat serverda)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._character_stats(p_uid uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  v_level integer;
  v_counts jsonb;
  v_equip jsonb;
  v_skills jsonb;
  v_base jsonb := '{}'::jsonb;
  v_skill_sum jsonb := '{}'::jsonb;
  v_total jsonb := '{}'::jsonb;
  v_stat text;
  v_n integer;
  v_b integer;
  v_e integer;
  v_s integer;
  v_power integer := 0;
BEGIN
  SELECT COALESCE(current_level, 1) INTO v_level FROM profiles WHERE id = p_uid;
  v_level := COALESCE(v_level, 1);

  SELECT COALESCE(jsonb_object_agg(kind, cnt), '{}'::jsonb) INTO v_counts
  FROM (
    SELECT _habit_stat_kind(h.name, h.type) AS kind, count(*)::int AS cnt
      FROM habit_logs l
      JOIN habits h ON h.id = l.habit_id
     WHERE l.user_id = p_uid
       AND l.completed
       AND l.log_date BETWEEN v_today - 29 AND v_today
     GROUP BY 1
  ) c;

  -- Kiyilgan kiyimlar bonusi
  SELECT COALESCE(jsonb_object_agg(k, s), '{}'::jsonb) INTO v_equip
  FROM (
    SELECT e.key AS k, sum((e.value)::int)::int AS s
      FROM user_loadout l
      CROSS JOIN LATERAL unnest(ARRAY[l.slot_head, l.slot_top, l.slot_bottom, l.slot_shoes]) AS slot(item_id)
      JOIN wearable_items w ON w.id = slot.item_id
      CROSS JOIN LATERAL jsonb_each_text(w.stat_bonus) e
     WHERE l.user_id = p_uid
     GROUP BY e.key
  ) q;

  -- Faol skillar
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'skill_id', skill_id, 'stat', stat, 'bonus', bonus, 'expires_at', expires_at) ORDER BY expires_at), '[]'::jsonb)
    INTO v_skills
    FROM user_skills
   WHERE user_id = p_uid AND expires_at > now();

  FOREACH v_stat IN ARRAY ARRAY['strength', 'speed', 'stamina', 'will'] LOOP
    v_n := COALESCE((v_counts->>v_stat)::int, 0);
    v_b := 10 + floor(v_level / 2.0)::int + floor(4 * sqrt(v_n))::int;
    v_e := COALESCE((v_equip->>v_stat)::int, 0);
    SELECT LEAST(15, COALESCE(sum(bonus), 0))::int INTO v_s
      FROM user_skills WHERE user_id = p_uid AND stat = v_stat AND expires_at > now();
    v_base := v_base || jsonb_build_object(v_stat, v_b);
    v_skill_sum := v_skill_sum || jsonb_build_object(v_stat, v_s);
    v_total := v_total || jsonb_build_object(v_stat, v_b + v_e + v_s);
    v_power := v_power + v_b + v_e + v_s;
  END LOOP;

  RETURN jsonb_build_object(
    'level', v_level,
    'habit_counts', v_counts,
    'base', v_base,
    'equipment', v_equip,
    'skill_bonus', v_skill_sum,
    'skills', v_skills,
    'total', v_total,
    'power', v_power);
END;
$$;
REVOKE EXECUTE ON FUNCTION public._character_stats(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_character_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  RETURN _character_stats(auth.uid());
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Skill sotib olish
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purchase_skill(p_skill_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_item skill_items%ROWTYPE;
  v_active integer;
  v_balance integer;
  v_expires timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF COALESCE((SELECT is_banned FROM profiles WHERE id = v_uid), false) THEN
    RAISE EXCEPTION 'banned';
  END IF;

  SELECT * INTO v_item FROM skill_items WHERE id = p_skill_id AND active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'unknown_item';
  END IF;

  PERFORM _lock_user_rewards(v_uid);

  SELECT COALESCE(sum(bonus), 0)::int INTO v_active
    FROM user_skills WHERE user_id = v_uid AND stat = v_item.stat AND expires_at > now();
  IF v_active + v_item.bonus > 15 THEN
    RAISE EXCEPTION 'skill_cap';
  END IF;

  UPDATE profiles SET coins = coins - v_item.price
   WHERE id = v_uid AND COALESCE(coins, 0) >= v_item.price
  RETURNING coins INTO v_balance;
  IF v_balance IS NULL THEN
    RAISE EXCEPTION 'insufficient_coins';
  END IF;

  v_expires := now() + make_interval(hours => v_item.hours);
  INSERT INTO user_skills (user_id, skill_id, stat, bonus, price_paid, expires_at)
  VALUES (v_uid, v_item.id, v_item.stat, v_item.bonus, v_item.price, v_expires);

  RETURN jsonb_build_object('coins', v_balance, 'skill_id', v_item.id, 'expires_at', v_expires,
                            'stats', _character_stats(v_uid));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_character_stats()  FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.purchase_skill(text)   FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_character_stats()  TO authenticated;
GRANT  EXECUTE ON FUNCTION public.purchase_skill(text)   TO authenticated;

COMMIT;
