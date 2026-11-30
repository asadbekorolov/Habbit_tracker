-- ============================================================================
-- 061: Halollik auditi — shubhali belgilar (habit_audit_flags)
-- ============================================================================
--   Flaglar qurilmada hisoblanadi (src/utils/integrityRules.ts): bosish vaqti
--   qurilmada, bosilgan zahoti yoziladi (oflayn navbat keyin yuborsa ham
--   to'g'ri qoladi), ekran vaqti faqat telefonda bor.
--   Server:
--     * jadvalga mijoz to'g'ridan-to'g'ri yozolmaydi, o'zgartira olmaydi va
--       o'chira olmaydi — faqat report_audit_flags() orqali qo'shadi;
--     * turi, sanasi (oxirgi 7 kun), odat egaligi, kalit va tafsilot hajmi
--       tekshiriladi; bir xil kalit ikki marta yozilmaydi;
--     * foydalanuvchi faqat o'z flaglarini o'qiydi.
--   Cheklov: qurilma flagni umuman yubormasligi mumkin (bu o'z-o'zini tahlil
--   vositasi, mukofot bilan bog'liq emas).
-- Qayta ishga tushirish xavfsiz.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.habit_audit_flags (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  flag_date   date NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('BURST_CHECK', 'LATE_NIGHT_DUMP', 'DISTRACTION_CONFLICT', 'SCREEN_TIME_EXCUSE')),
  habit_id    uuid REFERENCES public.habits(id) ON DELETE SET NULL,
  dedupe_key  text NOT NULL CHECK (char_length(dedupe_key) BETWEEN 1 AND 120),
  details     jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS habit_audit_flags_user_date_idx
  ON public.habit_audit_flags (user_id, flag_date DESC);

ALTER TABLE public.habit_audit_flags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS habit_audit_flags_own ON public.habit_audit_flags;
CREATE POLICY habit_audit_flags_own ON public.habit_audit_flags
  FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.habit_audit_flags FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.habit_audit_flags TO authenticated;

-- ----------------------------------------------------------------------------
-- report_audit_flags(p_flags jsonb) -> yangi yozilganlar soni
--   p_flags: [{ kind, date, habit_id?, key, details? }, ...] (ko'pi bilan 50)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.report_audit_flags(p_flags jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  v_item jsonb;
  v_kind text;
  v_date date;
  v_habit uuid;
  v_key text;
  v_details jsonb;
  v_inserted integer := 0;
  v_rows integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF COALESCE((SELECT is_banned FROM profiles WHERE id = v_uid), false) THEN
    RAISE EXCEPTION 'banned';
  END IF;
  IF p_flags IS NULL OR jsonb_typeof(p_flags) <> 'array' THEN
    RAISE EXCEPTION 'invalid_flags';
  END IF;
  IF jsonb_array_length(p_flags) > 50 THEN
    RAISE EXCEPTION 'too_many_flags';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_flags) LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'invalid_flags';
    END IF;

    v_kind := v_item->>'kind';
    IF v_kind IS NULL OR v_kind NOT IN ('BURST_CHECK', 'LATE_NIGHT_DUMP', 'DISTRACTION_CONFLICT', 'SCREEN_TIME_EXCUSE') THEN
      RAISE EXCEPTION 'invalid_kind';
    END IF;

    BEGIN
      v_date := (v_item->>'date')::date;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'invalid_date';
    END;
    IF v_date IS NULL OR v_date > v_today OR v_date < v_today - 7 THEN
      RAISE EXCEPTION 'invalid_date';
    END IF;

    v_key := v_item->>'key';
    IF v_key IS NULL OR v_key !~ '^[A-Za-z0-9_:-]{1,120}$' OR split_part(v_key, ':', 1) <> v_kind THEN
      RAISE EXCEPTION 'invalid_key';
    END IF;

    v_habit := NULL;
    IF v_item ? 'habit_id' AND jsonb_typeof(v_item->'habit_id') = 'string' THEN
      BEGIN
        v_habit := (v_item->>'habit_id')::uuid;
      EXCEPTION WHEN others THEN
        RAISE EXCEPTION 'invalid_habit';
      END;
      IF NOT EXISTS (SELECT 1 FROM habits WHERE id = v_habit AND user_id = v_uid) THEN
        RAISE EXCEPTION 'habit_not_owned';
      END IF;
    END IF;

    v_details := COALESCE(v_item->'details', '{}'::jsonb);
    IF jsonb_typeof(v_details) <> 'object' OR length(v_details::text) > 2000 THEN
      RAISE EXCEPTION 'invalid_details';
    END IF;

    INSERT INTO habit_audit_flags (user_id, flag_date, kind, habit_id, dedupe_key, details)
    VALUES (v_uid, v_date, v_kind, v_habit, v_key, v_details)
    ON CONFLICT (user_id, dedupe_key) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_inserted := v_inserted + v_rows;
  END LOOP;

  RETURN v_inserted;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.report_audit_flags(jsonb) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.report_audit_flags(jsonb) TO authenticated;

COMMIT;
