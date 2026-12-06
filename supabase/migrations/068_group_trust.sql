-- ============================================================================
-- 068: Ishonch va isbot — G6 (docs/groups-vision-2026-12.md)
-- ============================================================================
--   * Har guruh odati uchun tasdiqlash usuli:
--       admin — sardor/co-admin tasdiqlaydi (avvalgidek)
--       peer  — istalgan boshqa a'zo tasdiqlay oladi (sardor yuki kamayadi)
--       auto  — belgilash darhol hisoblanadi (masalan "suv ichish")
--     Rad etish — faqat sardor/co-admin.
--   * Rasmli isbot: odatga "rasm talab qilinsin" qo'yilsa, belgilashda rasm
--     shart. Rasm group-proofs bucket'ida: <guruh_id>/<foydalanuvchi_id>/...
--     Faqat guruh a'zolari ko'radi; egasi o'chira oladi (ilova 14 kundan
--     eski rasmlarini o'zi tozalaydi).
--   * Hafta kunlari: odat faqat tanlangan kunlarda (masalan Du–Ju). Boshqa
--     kuni belgilab bo'lmaydi, turtki ham yuborilmaydi. A'zolarning guruh
--     yaratgan shaxsiy nusxalari ham shu kunlarni oladi.
--
-- Eski ilova versiyalari ishlashda davom etadi: yangi parametrlar ixtiyoriy
-- (NULL — tahrirda o'zgarmaydi, yaratishda standart qiymat).
--
-- 067 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Ustunlar
-- ----------------------------------------------------------------------------
ALTER TABLE group_habits ADD COLUMN IF NOT EXISTS approval_mode text NOT NULL DEFAULT 'admin';
ALTER TABLE group_habits ADD COLUMN IF NOT EXISTS require_photo boolean NOT NULL DEFAULT false;
ALTER TABLE group_habits ADD COLUMN IF NOT EXISTS days_of_week integer[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}';
ALTER TABLE group_habit_logs ADD COLUMN IF NOT EXISTS proof_path text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'group_habits_approval_mode_check') THEN
    ALTER TABLE group_habits ADD CONSTRAINT group_habits_approval_mode_check CHECK (approval_mode IN ('admin', 'peer', 'auto'));
  END IF;
END $$;

-- Kunlar: 1..7, takrorsiz, tartiblangan; bo'sh — har kuni
CREATE OR REPLACE FUNCTION public._normalize_days(p_days integer[])
RETURNS integer[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    (SELECT array_agg(d ORDER BY d) FROM (SELECT DISTINCT d FROM unnest(p_days) d WHERE d BETWEEN 1 AND 7) x),
    '{1,2,3,4,5,6,7}'::integer[]);
$$;

-- ----------------------------------------------------------------------------
-- 2. Odat yaratish / tahrirlash (yangi parametrlar bilan)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_group_habit(uuid, text, text, text, integer, text);
CREATE OR REPLACE FUNCTION public.create_group_habit(
  p_group_id uuid, p_name text, p_emoji text, p_type text, p_target_value integer, p_unit text,
  p_approval_mode text DEFAULT NULL, p_require_photo boolean DEFAULT NULL, p_days integer[] DEFAULT NULL
)
RETURNS group_habits
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_habit group_habits;
  v_member RECORD;
  v_personal_habit_id uuid;
  v_by_group boolean;
BEGIN
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Faqat sardor yoki admin odat qo''sha oladi';
  END IF;
  IF p_approval_mode IS NOT NULL AND p_approval_mode NOT IN ('admin', 'peer', 'auto') THEN
    RAISE EXCEPTION 'invalid_mode';
  END IF;

  INSERT INTO group_habits(group_id, name, emoji, type, target_value, unit, approval_mode, require_photo, days_of_week)
  VALUES (p_group_id, p_name, p_emoji, COALESCE(p_type, 'positive'), COALESCE(p_target_value, 1), COALESCE(p_unit, ''),
          COALESCE(p_approval_mode, 'admin'), COALESCE(p_require_photo, false), _normalize_days(p_days))
  RETURNING * INTO v_habit;

  FOR v_member IN SELECT user_id FROM group_members WHERE group_id = p_group_id LOOP
    v_by_group := false;
    SELECT id INTO v_personal_habit_id
    FROM habits
    WHERE user_id = v_member.user_id AND is_active = true
      AND lower(btrim(name)) = lower(btrim(v_habit.name))
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_personal_habit_id IS NULL THEN
      INSERT INTO habits(user_id, name, emoji, type, target_value, unit, is_active, days_of_week)
      VALUES (v_member.user_id, v_habit.name, v_habit.emoji, v_habit.type, v_habit.target_value, v_habit.unit, true, v_habit.days_of_week)
      RETURNING id INTO v_personal_habit_id;
      v_by_group := true;
    END IF;

    INSERT INTO group_habit_links(group_habit_id, user_id, habit_id, created_by_group)
    VALUES (v_habit.id, v_member.user_id, v_personal_habit_id, v_by_group)
    ON CONFLICT (group_habit_id, user_id) DO NOTHING;
  END LOOP;

  RETURN v_habit;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[]) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.create_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[]) TO authenticated;

DROP FUNCTION IF EXISTS public.update_group_habit(uuid, text, text, text, integer, text);
CREATE OR REPLACE FUNCTION public.update_group_habit(
  p_habit_id uuid, p_name text, p_emoji text, p_type text, p_target_value integer, p_unit text,
  p_approval_mode text DEFAULT NULL, p_require_photo boolean DEFAULT NULL, p_days integer[] DEFAULT NULL
)
RETURNS group_habits
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
  v_habit group_habits;
BEGIN
  SELECT group_id INTO v_group_id FROM group_habits WHERE id = p_habit_id AND archived_at IS NULL;
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'Odat topilmadi';
  END IF;
  IF NOT is_group_admin(v_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Faqat sardor yoki admin tahrirlay oladi';
  END IF;
  IF p_approval_mode IS NOT NULL AND p_approval_mode NOT IN ('admin', 'peer', 'auto') THEN
    RAISE EXCEPTION 'invalid_mode';
  END IF;

  UPDATE group_habits
  SET name = p_name, emoji = p_emoji, type = COALESCE(p_type, 'positive'),
      target_value = COALESCE(p_target_value, 1), unit = COALESCE(p_unit, ''),
      approval_mode = COALESCE(p_approval_mode, approval_mode),
      require_photo = COALESCE(p_require_photo, require_photo),
      days_of_week = CASE WHEN p_days IS NULL THEN days_of_week ELSE _normalize_days(p_days) END
  WHERE id = p_habit_id
  RETURNING * INTO v_habit;

  -- Faqat guruh yaratgan nusxalar yangilanadi (a'zoning o'z odati — o'ziniki)
  UPDATE habits h
  SET name = v_habit.name, emoji = v_habit.emoji, type = v_habit.type,
      target_value = v_habit.target_value, unit = v_habit.unit, days_of_week = v_habit.days_of_week
  FROM group_habit_links gl
  WHERE gl.group_habit_id = p_habit_id AND gl.habit_id = h.id AND gl.created_by_group;

  RETURN v_habit;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.update_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[]) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.update_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[]) TO authenticated;

-- Yangi a'zo: guruh odatlarining nusxalari kunlari bilan
CREATE OR REPLACE FUNCTION public.provision_group_habits_for_new_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gh RECORD;
  v_personal_habit_id uuid;
  v_by_group boolean;
BEGIN
  FOR v_gh IN SELECT * FROM group_habits WHERE group_id = NEW.group_id AND archived_at IS NULL LOOP
    IF NOT EXISTS (SELECT 1 FROM group_habit_links WHERE group_habit_id = v_gh.id AND user_id = NEW.user_id) THEN
      v_by_group := false;
      SELECT id INTO v_personal_habit_id
      FROM habits
      WHERE user_id = NEW.user_id AND is_active = true
        AND lower(btrim(name)) = lower(btrim(v_gh.name))
      ORDER BY created_at ASC
      LIMIT 1;

      IF v_personal_habit_id IS NULL THEN
        INSERT INTO habits(user_id, name, emoji, type, target_value, unit, is_active, days_of_week)
        VALUES (NEW.user_id, v_gh.name, v_gh.emoji, v_gh.type, v_gh.target_value, v_gh.unit, true, v_gh.days_of_week)
        RETURNING id INTO v_personal_habit_id;
        v_by_group := true;
      END IF;

      INSERT INTO group_habit_links(group_habit_id, user_id, habit_id, created_by_group)
      VALUES (v_gh.id, NEW.user_id, v_personal_habit_id, v_by_group)
      ON CONFLICT (group_habit_id, user_id) DO NOTHING;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Belgilash: kunlar, rasm, tasdiqlash usuli
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.log_group_habit(uuid, uuid, date, boolean, integer, text);
CREATE OR REPLACE FUNCTION public.log_group_habit(
  p_group_habit_id uuid,
  p_group_id uuid,
  p_log_date date,
  p_completed boolean,
  p_reps integer,
  p_proof_note text,
  p_proof_path text DEFAULT NULL
)
RETURNS group_habit_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_habit group_habits;
  v_path text := NULLIF(btrim(COALESCE(p_proof_path, '')), '');
  v_auto boolean;
  v_row group_habit_logs;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND COALESCE(is_banned, false)) THEN
    RAISE EXCEPTION 'banned';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = p_group_id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'Siz bu guruh a''zosi emassiz';
  END IF;
  SELECT * INTO v_habit FROM group_habits
  WHERE id = p_group_habit_id AND group_id = p_group_id AND archived_at IS NULL;
  IF v_habit.id IS NULL THEN
    RAISE EXCEPTION 'habit_not_found';
  END IF;
  IF NOT is_log_date_open(p_log_date) THEN
    RAISE EXCEPTION 'date_locked';
  END IF;

  IF COALESCE(p_completed, false) THEN
    IF NOT (extract(isodow FROM p_log_date)::int = ANY (v_habit.days_of_week)) THEN
      RAISE EXCEPTION 'not_scheduled';
    END IF;
    -- Rasm faqat o'z papkasidan (<guruh>/<men>/...)
    IF v_path IS NOT NULL AND (length(v_path) > 300 OR v_path NOT LIKE p_group_id::text || '/' || v_uid::text || '/%' OR v_path LIKE '%..%') THEN
      RAISE EXCEPTION 'invalid_proof';
    END IF;
    IF v_habit.require_photo AND v_path IS NULL THEN
      RAISE EXCEPTION 'photo_required';
    END IF;
  END IF;

  -- Sardor/co-admin o'zini o'zi tekshirmaydi; "auto" odat — hamma uchun darhol
  v_auto := COALESCE(p_completed, false) AND (is_group_admin(p_group_id, v_uid) OR v_habit.approval_mode = 'auto');

  INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, reps, proof_note, proof_path,
                                approval_status, approved_by, approved_at)
  VALUES (p_group_habit_id, p_group_id, v_uid, p_log_date, p_completed, GREATEST(1, COALESCE(p_reps, 1)), p_proof_note, v_path,
          CASE WHEN v_auto THEN 'auto' ELSE 'pending' END,
          CASE WHEN v_auto THEN v_uid END,
          CASE WHEN v_auto THEN now() END)
  ON CONFLICT (group_habit_id, user_id, log_date)
  DO UPDATE SET
    completed = EXCLUDED.completed,
    reps = EXCLUDED.reps,
    proof_note = EXCLUDED.proof_note,
    proof_path = EXCLUDED.proof_path,
    -- Qayta yuborish = yangi ko'rib chiqish so'rovi
    approval_status = EXCLUDED.approval_status,
    approved_by = EXCLUDED.approved_by,
    approved_at = EXCLUDED.approved_at,
    reject_reason = NULL
  RETURNING * INTO v_row;

  IF v_auto THEN
    PERFORM _group_reward_on_approve(v_row.id);
  END IF;

  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.log_group_habit(uuid, uuid, date, boolean, integer, text, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.log_group_habit(uuid, uuid, date, boolean, integer, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Tasdiqlash: sardor yoki ("peer" odatda) boshqa a'zo
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_group_log(p_log_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_log group_habit_logs;
  v_mode text;
BEGIN
  SELECT * INTO v_log FROM group_habit_logs WHERE id = p_log_id;
  IF v_log.id IS NULL THEN
    RAISE EXCEPTION 'Log topilmadi';
  END IF;

  IF NOT is_group_admin(v_log.group_id, v_uid) AND NOT is_site_admin() THEN
    SELECT approval_mode INTO v_mode FROM group_habits WHERE id = v_log.group_habit_id;
    IF COALESCE(v_mode, 'admin') <> 'peer' OR NOT is_group_member(v_log.group_id, v_uid) THEN
      RAISE EXCEPTION 'not_group_admin';
    END IF;
    IF v_log.user_id = v_uid THEN
      RAISE EXCEPTION 'cannot_approve_own';
    END IF;
    IF v_log.approval_status IS DISTINCT FROM 'pending' OR NOT COALESCE(v_log.completed, false) THEN
      RAISE EXCEPTION 'not_pending';
    END IF;
  END IF;

  UPDATE group_habit_logs
  SET approval_status = 'approved', approved_by = v_uid, approved_at = now(), reject_reason = NULL
  WHERE id = p_log_id;

  PERFORM _group_reward_on_approve(p_log_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.approve_group_log(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.approve_group_log(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Turtki: bugun hech qaysi odat rejalashtirilmagan bo'lsa — yo'q
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.nudge_member(p_group_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := tashkent_today();
  v_group_name text;
BEGIN
  SELECT name INTO v_group_name FROM groups WHERE id = p_group_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_member(p_group_id, v_uid) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  IF p_user_id = v_uid THEN
    RAISE EXCEPTION 'cannot_nudge_self';
  END IF;
  IF NOT is_group_member(p_group_id, p_user_id) THEN
    RAISE EXCEPTION 'not_member';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM group_habits
    WHERE group_id = p_group_id AND archived_at IS NULL
      AND extract(isodow FROM v_today)::int = ANY (days_of_week)
  ) THEN
    RAISE EXCEPTION 'nothing_today';
  END IF;
  IF EXISTS (
    SELECT 1 FROM group_habit_logs
    WHERE group_id = p_group_id AND user_id = p_user_id AND log_date = v_today
      AND COALESCE(completed, false) AND COALESCE(approval_status, 'approved') <> 'rejected'
  ) THEN
    RAISE EXCEPTION 'already_done';
  END IF;
  IF (SELECT count(*) FROM group_nudges WHERE from_user = v_uid AND nudge_date = v_today) >= 30 THEN
    RAISE EXCEPTION 'nudge_limit';
  END IF;

  INSERT INTO group_nudges (group_id, from_user, to_user, nudge_date)
  VALUES (p_group_id, v_uid, p_user_id, v_today)
  ON CONFLICT (group_id, from_user, to_user, nudge_date) DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'already_nudged';
  END IF;

  INSERT INTO notifications (user_id, title, body, type, link)
  VALUES (p_user_id, v_group_name, _public_name(v_uid), 'group_nudge', 'groups/' || p_group_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.nudge_member(uuid, uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.nudge_member(uuid, uuid) TO authenticated;

-- Boshqa bucket'lardagi uuid bo'lmagan papka nomlarida siyosat xato bermasin
CREATE OR REPLACE FUNCTION public._uuid_or_null(p text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE WHEN p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN p::uuid END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Rasmlar ombori (Supabase Storage). Lokal test bazasida storage yo'q —
--    shuning uchun shartli.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage')
     AND EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'storage' AND tablename = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('group-proofs', 'group-proofs', false, 2097152, ARRAY['image/jpeg', 'image/webp'])
    ON CONFLICT (id) DO UPDATE
      SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

    EXECUTE 'DROP POLICY IF EXISTS "group_proofs_insert_own" ON storage.objects';
    EXECUTE $p$CREATE POLICY "group_proofs_insert_own" ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'group-proofs'
        AND (storage.foldername(name))[2] = auth.uid()::text
        AND public.is_group_member(public._uuid_or_null((storage.foldername(name))[1]), auth.uid()))$p$;

    EXECUTE 'DROP POLICY IF EXISTS "group_proofs_select_members" ON storage.objects';
    EXECUTE $p$CREATE POLICY "group_proofs_select_members" ON storage.objects FOR SELECT TO authenticated
      USING (bucket_id = 'group-proofs'
        AND public.is_group_member(public._uuid_or_null((storage.foldername(name))[1]), auth.uid()))$p$;

    EXECUTE 'DROP POLICY IF EXISTS "group_proofs_delete_own" ON storage.objects';
    EXECUTE $p$CREATE POLICY "group_proofs_delete_own" ON storage.objects FOR DELETE TO authenticated
      USING (bucket_id = 'group-proofs' AND (storage.foldername(name))[2] = auth.uid()::text)$p$;
  END IF;
END $$;

COMMIT;
