-- ============================================================================
-- 084: Akkaunt hayot sikli (docs/auth-sync-audit-2026-12.md)
-- ============================================================================
--   Akkauntni o'chirish (delete_own_account → auth.users → profiles kaskadi)
--   ON DELETE qoidasi yo'q tashqi kalitlarda to'xtab qolardi: masalan guruh
--   adminlari tasdiqlagan belgilar (group_habit_logs.approved_by, 032).
--   Natija: "xatolik" — akkaunt o'chmaydi, fayllari esa allaqachon o'chgan.
--
--   Endi profiles(id) / auth.users(id) ga ishora qiluvchi, ON DELETE qoidasi
--   yo'q (NO ACTION / RESTRICT) va NULL bo'la oladigan barcha ustunlar
--   ON DELETE SET NULL ga o'tkaziladi (yozuv qoladi, muallif — noma'lum).
--   NOT NULL ustunlar o'zgartirilmaydi — ular NOTICE bilan ko'rsatiladi.
--
-- 083 dan keyin ishga tushiriladi. Idempotent.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  r record;
  v_nullable boolean;
BEGIN
  FOR r IN
    SELECT c.conname, c.conrelid::regclass AS tbl, a.attname AS col, a.attnotnull,
           c.confrelid::regclass AS ref, ra.attname AS ref_col
      FROM pg_constraint c
      JOIN pg_attribute a  ON a.attrelid = c.conrelid  AND a.attnum = c.conkey[1]
      JOIN pg_attribute ra ON ra.attrelid = c.confrelid AND ra.attnum = c.confkey[1]
      JOIN pg_namespace n  ON n.oid = (SELECT relnamespace FROM pg_class WHERE oid = c.conrelid)
     WHERE c.contype = 'f'
       AND array_length(c.conkey, 1) = 1
       AND c.confdeltype IN ('a', 'r')
       AND n.nspname = 'public'
       AND c.confrelid IN ('public.profiles'::regclass, to_regclass('auth.users'))
  LOOP
    IF r.attnotnull THEN
      RAISE NOTICE '084: % .% (NOT NULL) — qo''lda ko''rib chiqing', r.tbl, r.col;
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %s(%I) ON DELETE SET NULL',
                   r.tbl, r.conname, r.col, r.ref, r.ref_col);
  END LOOP;
END $$;

-- 017 dagi tekshirish (approved_by FK yo'q bazada — masalan sinov sxemasida)
DO $$
BEGIN
  IF to_regclass('public.group_habit_logs') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'group_habit_logs' AND column_name = 'approved_by')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint c
                      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
                     WHERE c.conrelid = 'public.group_habit_logs'::regclass AND c.contype = 'f' AND a.attname = 'approved_by') THEN
    UPDATE public.group_habit_logs g SET approved_by = NULL
     WHERE approved_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = g.approved_by);
    ALTER TABLE public.group_habit_logs
      ADD CONSTRAINT group_habit_logs_approved_by_fkey FOREIGN KEY (approved_by)
      REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END $$;

COMMIT;
