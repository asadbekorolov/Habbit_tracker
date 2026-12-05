-- 063: Kun tartibi (routines, routine_items) — tiklash va mustahkamlash.
--
-- Muammo: foydalanuvchilar yaratgan kun tartibi saqlanmasdi. 045 qo'lda
-- qo'llanadigan davrda yozilgan: jadval bo'lmagan yoki huquqlari
-- (GRANT) berilmagan bazada INSERT jim rad etilardi, ilova esa xatoni
-- yashirardi. Bu migratsiya qayta ishga tushirishga chidamli:
--   * jadvallar va ustunlar yo'q bo'lsa — yaratadi;
--   * RLS qoidalarini aniq qayta yozadi (faqat egasi; band begona
--     odatga bog'lanmaydi);
--   * authenticated rolga aniq huquq beradi, anon'dan olib qo'yadi.
BEGIN;

CREATE TABLE IF NOT EXISTS public.routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  time_start time NOT NULL,
  time_end time NOT NULL,
  icon_name text NOT NULL DEFAULT 'Sun',
  days_of_week int[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.routine_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  routine_id uuid NOT NULL REFERENCES public.routines(id) ON DELETE CASCADE,
  habit_id uuid REFERENCES public.habits(id) ON DELETE SET NULL,
  title text NOT NULL,
  order_index int NOT NULL DEFAULT 0,
  is_completed_today boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Qisman yaratilgan eski jadvallar uchun
ALTER TABLE public.routines ADD COLUMN IF NOT EXISTS icon_name text NOT NULL DEFAULT 'Sun';
ALTER TABLE public.routines ADD COLUMN IF NOT EXISTS days_of_week int[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}';
ALTER TABLE public.routines ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.routines ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.routine_items ADD COLUMN IF NOT EXISTS habit_id uuid REFERENCES public.habits(id) ON DELETE SET NULL;
ALTER TABLE public.routine_items ADD COLUMN IF NOT EXISTS order_index int NOT NULL DEFAULT 0;
ALTER TABLE public.routine_items ADD COLUMN IF NOT EXISTS is_completed_today boolean NOT NULL DEFAULT false;
ALTER TABLE public.routine_items ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS routines_user_id_idx ON public.routines (user_id);
CREATE INDEX IF NOT EXISTS routine_items_routine_id_idx ON public.routine_items (routine_id);

ALTER TABLE public.routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage routines" ON public.routines;
DROP POLICY IF EXISTS routines_own ON public.routines;
CREATE POLICY routines_own ON public.routines
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can manage routine items" ON public.routine_items;
DROP POLICY IF EXISTS routine_items_own ON public.routine_items;
CREATE POLICY routine_items_own ON public.routine_items
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.routines r WHERE r.id = routine_items.routine_id AND r.user_id = auth.uid()))
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.routines r WHERE r.id = routine_items.routine_id AND r.user_id = auth.uid())
    AND (routine_items.habit_id IS NULL
         OR EXISTS (SELECT 1 FROM public.habits h WHERE h.id = routine_items.habit_id AND h.user_id = auth.uid()))
  );

REVOKE ALL ON public.routines, public.routine_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routines, public.routine_items TO authenticated;

COMMIT;

-- API (PostgREST) yangi jadvallarni darhol ko'rsin
NOTIFY pgrst, 'reload schema';
