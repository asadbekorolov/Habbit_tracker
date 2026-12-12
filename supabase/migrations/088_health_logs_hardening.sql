-- ============================================================================
-- 088 — Sog'liq ma'lumotlari auditi (docs/health-audit-2026-12.md)
--
-- `health_logs` jadvali repo migratsiyalarida yaratilmagan (Supabase panelida
-- qo'lda ochilgan), shuning uchun ustunlari, cheklovlari, tashqi kaliti va
-- siyosatlari kafolatlanmagan edi. Bu migratsiya:
--
--   1. Jadval va ustunlarni kafolatlaydi (yangi baza / sinov sxemasi uchun ham;
--      `calories`, `heart_rate` ilovada bor, migratsiyada yo'q edi). Uyqu,
--      ekran va suv ustunlari butun son bo'lsa — kasrga kengaytiriladi.
--   2. Qiymatlar chegarasi serverda: trigger oraliqqa keltiradi (uyqu va ekran
--      0..24 soat, qadam 0..200 000, suv 0..20 L, kaloriya 0..20 000, puls
--      20..250, daqiqalar 0..1440) va kelajak sanasini rad etadi. CHECK emas —
--      eski noto'g'ri qatorlar migratsiyani to'xtatmasin.
--   3. Hisob o'chirilganda sog'liq ma'lumoti ham o'chadi: `user_id` tashqi
--      kaliti ON DELETE CASCADE (084 NO ACTION kalitlarni SET NULL qilgan —
--      qatorlar egasiz qolishi mumkin edi). Egasiz qatorlar tozalanadi.
--      Xuddi shu `daily_notes` va `weekly_reflections` uchun.
--   4. Faqat egasi: uchala jadvaldagi barcha siyosatlar (panelda qo'lda
--      qo'shilganlari ham) olib tashlanib, bitta "faqat egasi" siyosati
--      qoladi; anon huquqlari olinadi.
--
-- Qayta ishga tushirishga chidamli.
-- ============================================================================

BEGIN;

-- ── 1. Jadval va ustunlar ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.health_logs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL,
  log_date            date NOT NULL,
  steps               integer,
  sleep_hours         numeric,
  water_glasses       numeric,          -- litr (nomi tarixiy)
  screen_time_hours   numeric,
  nature_time_minutes integer,
  social_time_minutes integer,
  calories            integer,
  heart_rate          integer,
  created_at          timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.health_logs ADD COLUMN IF NOT EXISTS steps               integer;
ALTER TABLE public.health_logs ADD COLUMN IF NOT EXISTS sleep_hours         numeric;
ALTER TABLE public.health_logs ADD COLUMN IF NOT EXISTS water_glasses       numeric;
ALTER TABLE public.health_logs ADD COLUMN IF NOT EXISTS screen_time_hours   numeric;
ALTER TABLE public.health_logs ADD COLUMN IF NOT EXISTS nature_time_minutes integer;
ALTER TABLE public.health_logs ADD COLUMN IF NOT EXISTS social_time_minutes integer;
ALTER TABLE public.health_logs ADD COLUMN IF NOT EXISTS calories            integer;
ALTER TABLE public.health_logs ADD COLUMN IF NOT EXISTS heart_rate          integer;
CREATE UNIQUE INDEX IF NOT EXISTS health_logs_user_date_key ON public.health_logs (user_id, log_date);

-- Kasr qiymatlar (7.5 soat, 0.25 L) saqlansin: ustun butun son bo'lib ochilgan
-- bo'lsa, kengaytiriladi (yo'qotishsiz). Allaqachon kasr tipida bo'lsa — tegilmaydi.
DO $$
DECLARE
  v_col text;
BEGIN
  FOREACH v_col IN ARRAY ARRAY['sleep_hours', 'screen_time_hours', 'water_glasses'] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'health_logs' AND column_name = v_col
                  AND data_type IN ('smallint', 'integer', 'bigint')) THEN
      EXECUTE format('ALTER TABLE public.health_logs ALTER COLUMN %I TYPE numeric USING %I::numeric', v_col, v_col);
    END IF;
  END LOOP;
END $$;

-- ── 2. Qiymatlar chegarasi ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._health_log_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Kelajak sanasi (qurilma soati noto'g'ri yoki o'zgartirilgan mijoz).
  -- Faqat yangi qator yoki sana o'zgarganda: eski qatorni tizim yangilashi
  -- (masalan tashqi kalit) hech qachon to'xtamasin.
  IF (TG_OP = 'INSERT' OR NEW.log_date IS DISTINCT FROM OLD.log_date)
     AND NEW.log_date > public.tashkent_today() THEN
    RAISE EXCEPTION 'health_date_future';
  END IF;

  IF NEW.steps IS NOT NULL THEN NEW.steps := LEAST(GREATEST(NEW.steps, 0), 200000); END IF;
  IF NEW.sleep_hours IS NOT NULL THEN NEW.sleep_hours := round(LEAST(GREATEST(NEW.sleep_hours, 0), 24)::numeric, 2); END IF;
  IF NEW.screen_time_hours IS NOT NULL THEN NEW.screen_time_hours := round(LEAST(GREATEST(NEW.screen_time_hours, 0), 24)::numeric, 2); END IF;
  IF NEW.water_glasses IS NOT NULL THEN NEW.water_glasses := round(LEAST(GREATEST(NEW.water_glasses, 0), 20)::numeric, 2); END IF;
  IF NEW.calories IS NOT NULL THEN NEW.calories := LEAST(GREATEST(NEW.calories, 0), 20000); END IF;
  IF NEW.heart_rate IS NOT NULL AND (NEW.heart_rate < 20 OR NEW.heart_rate > 250) THEN NEW.heart_rate := NULL; END IF;
  IF NEW.nature_time_minutes IS NOT NULL THEN NEW.nature_time_minutes := LEAST(GREATEST(NEW.nature_time_minutes, 0), 1440); END IF;
  IF NEW.social_time_minutes IS NOT NULL THEN NEW.social_time_minutes := LEAST(GREATEST(NEW.social_time_minutes, 0), 1440); END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_health_log_guard ON public.health_logs;
CREATE TRIGGER trg_health_log_guard
  BEFORE INSERT OR UPDATE ON public.health_logs
  FOR EACH ROW EXECUTE FUNCTION public._health_log_guard();

-- ── 3 va 4. Egasi bilan birga o'chish + faqat egasi ─────────────────────────
DO $$
DECLARE
  v_tbl text;
  v_reg regclass;
  r record;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['health_logs', 'daily_notes', 'weekly_reflections'] LOOP
    v_reg := to_regclass('public.' || v_tbl);
    IF v_reg IS NULL THEN
      RAISE NOTICE '088: % jadvali yo''q — o''tkazib yuborildi', v_tbl;
      CONTINUE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = v_reg AND attname = 'user_id' AND NOT attisdropped) THEN
      RAISE NOTICE '088: %.user_id yo''q — o''tkazib yuborildi', v_tbl;
      CONTINUE;
    END IF;

    -- Egasiz qatorlar (o'chirilgan hisoblar ma'lumoti)
    EXECUTE format('DELETE FROM public.%I t WHERE t.user_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = t.user_id)', v_tbl);

    -- user_id dagi barcha tashqi kalitlar → bitta, CASCADE
    FOR r IN
      SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
       WHERE c.conrelid = v_reg AND c.contype = 'f'
         AND array_length(c.conkey, 1) = 1 AND a.attname = 'user_id'
    LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', v_tbl, r.conname);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE',
                   v_tbl, v_tbl || '_user_id_fkey');
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN user_id SET NOT NULL', v_tbl);

    -- Faqat egasi (panelda qo'lda qo'shilgan har qanday siyosat ham ketadi)
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
    FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = v_tbl LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, v_tbl);
    END LOOP;
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)',
                   v_tbl || '_owner_all', v_tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, PUBLIC', v_tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', v_tbl);
  END LOOP;
END $$;

COMMIT;
