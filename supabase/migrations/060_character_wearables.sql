-- ============================================================================
-- 060: 2D personaj — jins va kiyimlar (Paper-Doll)
-- ============================================================================
--   * profiles.gender ('male' | 'female' | NULL) — personaj qomati uchun.
--     Shaxsiy ustun: boshqalarga SELECT berilmaydi (o'zi get_my_profile orqali
--     o'qiydi), o'zi UPDATE qila oladi.
--   * wearable_items — kiyim katalogi (slot: head / top / bottom / shoes).
--     Narx faqat shu yerda; mijoz narx yubormaydi. Frontend nusxasi:
--     src/utils/wearables.ts (tests/wearables.test.ts solishtiradi).
--   * user_wearables — kimda qaysi kiyim bor (doimiy, muddatsiz) va qancha
--     to'langan. user_loadout — har slotda nima kiyilgan.
--   * Jadvallarga mijoz to'g'ridan-to'g'ri yozolmaydi; hamma narsa RPC orqali:
--       get_my_wearables()               -> { owned: [...], loadout: {...} }
--       purchase_wearable(p_item_id)     -> { coins, item_id, loadout }  (sotib olib, darhol kiyadi)
--       equip_wearable(p_slot, p_item_id) -> loadout (NULL — slotni yechish)
-- Qayta ishga tushirish xavfsiz.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Jins
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'profiles_gender_check' AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_gender_check CHECK (gender IS NULL OR gender IN ('male', 'female'));
  END IF;
END $$;

REVOKE SELECT (gender), INSERT (gender) ON public.profiles FROM anon, authenticated;
GRANT UPDATE (gender) ON public.profiles TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Katalog
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wearable_items (
  id         text PRIMARY KEY,
  slot       text NOT NULL CHECK (slot IN ('head', 'top', 'bottom', 'shoes')),
  price      integer NOT NULL CHECK (price > 0),
  sort_order integer NOT NULL DEFAULT 0,
  active     boolean NOT NULL DEFAULT true
);

ALTER TABLE public.wearable_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS wearable_items_read ON public.wearable_items;
CREATE POLICY wearable_items_read ON public.wearable_items FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.wearable_items FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.wearable_items TO authenticated;

INSERT INTO public.wearable_items (id, slot, price, sort_order) VALUES
  ('head_cap',        'head',   120, 1),
  ('head_glasses',    'head',   150, 2),
  ('head_headphones', 'head',   250, 3),
  ('top_tshirt',      'top',    100, 1),
  ('top_singlet',     'top',    200, 2),
  ('top_hoodie',      'top',    300, 3),
  ('bottom_shorts',   'bottom', 100, 1),
  ('bottom_joggers',  'bottom', 220, 2),
  ('shoes_basic',     'shoes',  120, 1),
  ('shoes_neon',      'shoes',  350, 2)
ON CONFLICT (id) DO UPDATE SET
  slot = EXCLUDED.slot, price = EXCLUDED.price, sort_order = EXCLUDED.sort_order;

-- ----------------------------------------------------------------------------
-- 3. Egalik va kiyilgan to'plam
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_wearables (
  user_id      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id      text NOT NULL REFERENCES public.wearable_items(id),
  price_paid   integer NOT NULL,
  purchased_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.user_loadout (
  user_id     uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  slot_head   text REFERENCES public.wearable_items(id),
  slot_top    text REFERENCES public.wearable_items(id),
  slot_bottom text REFERENCES public.wearable_items(id),
  slot_shoes  text REFERENCES public.wearable_items(id),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_wearables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_loadout ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_wearables_own ON public.user_wearables;
CREATE POLICY user_wearables_own ON public.user_wearables FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS user_loadout_own ON public.user_loadout;
CREATE POLICY user_loadout_own ON public.user_loadout FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.user_wearables FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.user_loadout FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_wearables TO authenticated;
GRANT SELECT ON public.user_loadout TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. RPC'lar
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._loadout_json(p_uid uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'head',   l.slot_head,
    'top',    l.slot_top,
    'bottom', l.slot_bottom,
    'shoes',  l.slot_shoes)
  FROM (SELECT 1) one
  LEFT JOIN user_loadout l ON l.user_id = p_uid;
$$;
REVOKE EXECUTE ON FUNCTION public._loadout_json(uuid) FROM PUBLIC, anon, authenticated;

-- Slotga kiyim qo'yish (yoki NULL — yechish). Egalik tekshirilgan deb hisoblanadi.
CREATE OR REPLACE FUNCTION public._set_loadout_slot(p_uid uuid, p_slot text, p_item_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO user_loadout (user_id) VALUES (p_uid) ON CONFLICT (user_id) DO NOTHING;
  IF p_slot = 'head' THEN
    UPDATE user_loadout SET slot_head = p_item_id, updated_at = now() WHERE user_id = p_uid;
  ELSIF p_slot = 'top' THEN
    UPDATE user_loadout SET slot_top = p_item_id, updated_at = now() WHERE user_id = p_uid;
  ELSIF p_slot = 'bottom' THEN
    UPDATE user_loadout SET slot_bottom = p_item_id, updated_at = now() WHERE user_id = p_uid;
  ELSIF p_slot = 'shoes' THEN
    UPDATE user_loadout SET slot_shoes = p_item_id, updated_at = now() WHERE user_id = p_uid;
  ELSE
    RAISE EXCEPTION 'invalid_slot';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._set_loadout_slot(uuid, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_wearables()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  RETURN jsonb_build_object(
    'owned', COALESCE((SELECT jsonb_agg(item_id ORDER BY purchased_at) FROM user_wearables WHERE user_id = v_uid), '[]'::jsonb),
    'loadout', _loadout_json(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.purchase_wearable(p_item_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_item wearable_items%ROWTYPE;
  v_balance integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF COALESCE((SELECT is_banned FROM profiles WHERE id = v_uid), false) THEN
    RAISE EXCEPTION 'banned';
  END IF;

  SELECT * INTO v_item FROM wearable_items WHERE id = p_item_id AND active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'unknown_item';
  END IF;

  PERFORM _lock_user_rewards(v_uid);

  IF EXISTS (SELECT 1 FROM user_wearables WHERE user_id = v_uid AND item_id = p_item_id) THEN
    RAISE EXCEPTION 'already_owned';
  END IF;

  UPDATE profiles SET coins = coins - v_item.price
   WHERE id = v_uid AND COALESCE(coins, 0) >= v_item.price
  RETURNING coins INTO v_balance;

  IF v_balance IS NULL THEN
    RAISE EXCEPTION 'insufficient_coins';
  END IF;

  INSERT INTO user_wearables (user_id, item_id, price_paid) VALUES (v_uid, p_item_id, v_item.price);
  PERFORM _set_loadout_slot(v_uid, v_item.slot, p_item_id);

  RETURN jsonb_build_object('coins', v_balance, 'item_id', p_item_id, 'loadout', _loadout_json(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.equip_wearable(p_slot text, p_item_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF p_slot IS NULL OR p_slot NOT IN ('head', 'top', 'bottom', 'shoes') THEN
    RAISE EXCEPTION 'invalid_slot';
  END IF;

  IF p_item_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM wearable_items WHERE id = p_item_id AND slot = p_slot) THEN
      RAISE EXCEPTION 'invalid_slot';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM user_wearables WHERE user_id = v_uid AND item_id = p_item_id) THEN
      RAISE EXCEPTION 'not_owned';
    END IF;
  END IF;

  PERFORM _set_loadout_slot(v_uid, p_slot, p_item_id);
  RETURN _loadout_json(v_uid);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_wearables()               FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.purchase_wearable(text)          FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.equip_wearable(text, text)       FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_my_wearables()               TO authenticated;
GRANT  EXECUTE ON FUNCTION public.purchase_wearable(text)          TO authenticated;
GRANT  EXECUTE ON FUNCTION public.equip_wearable(text, text)       TO authenticated;

COMMIT;
