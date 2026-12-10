-- ============================================================================
-- 078: Muassasa qatlami — G16 (docs/groups-vision-2026-12.md, E7)
-- ============================================================================
--   * Maktab (institutions): direktor yoki mas'ul yaratadi, 8 belgili maktab
--     kodi oladi. Bir kishi 3 tagacha maktab yaratadi.
--   * O'qituvchi (sinf guruhi sardori) o'z sinfini maktab kodi bilan ulaydi
--     — bu uning roziligi. Uzish: sinf sardori yoki maktab egasi.
--   * Maktab reytingi: faqat sinflar kesimida umumlashgan ko'rsatkich
--     (o'rtacha bajarilish foizi, bugungi foiz, ishtirokchilar soni).
--     O'quvchi ismlari, lenta, izohlar — maktab darajasida ko'rinmaydi.
--     Reytingni maktab egasi va ulangan sinflarning sardorlari ko'radi.
--   * Kod taxminidan himoya: noto'g'ri urinishlar kuniga 10 ta.
--
-- 077 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS institutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institutions_owner_idx ON institutions (owner_id);

ALTER TABLE groups ADD COLUMN IF NOT EXISTS institution_id uuid REFERENCES institutions(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS groups_institution_idx ON groups (institution_id) WHERE institution_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS institution_code_attempts (
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institution_code_attempts_idx ON institution_code_attempts (user_id, at DESC);

ALTER TABLE institutions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS institutions_select ON institutions;
CREATE POLICY institutions_select ON institutions FOR SELECT USING (owner_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON institutions FROM anon, authenticated;

ALTER TABLE institution_code_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON institution_code_attempts FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- Yordamchilar
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._new_institution_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path = public
AS $$
DECLARE
  v_code text;
BEGIN
  LOOP
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM institutions WHERE code = v_code);
  END LOOP;
  RETURN v_code;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._new_institution_code() FROM PUBLIC, anon, authenticated;

-- Sinfning davrdagi bajarilishi: rejadagi (ishtirokchi, odat, kun) va
-- tasdiqlangan bajarilishlar soni. Kuzatuvchilar (sardorlar) hisobga kirmaydi.
CREATE OR REPLACE FUNCTION public._class_completion(p_group_id uuid, p_from date, p_to date)
RETURNS TABLE (members integer, planned bigint, done bigint, today_planned bigint, today_done bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH m AS (
    SELECT gm.user_id, (gm.joined_at AT TIME ZONE 'Asia/Tashkent')::date AS jd
    FROM group_members gm
    WHERE gm.group_id = p_group_id AND NOT _is_class_observer(p_group_id, gm.user_id)
  ), s AS (
    SELECT h.id AS habit_id, d::date AS d
    FROM group_habits h
    CROSS JOIN generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
    WHERE h.group_id = p_group_id
      AND (h.created_at AT TIME ZONE 'Asia/Tashkent')::date <= d::date
      AND (h.archived_at IS NULL OR (h.archived_at AT TIME ZONE 'Asia/Tashkent')::date > d::date)
      AND extract(isodow FROM d)::int = ANY (_normalize_days(h.days_of_week))
  ), p AS (
    SELECT s.d, EXISTS (
      SELECT 1 FROM group_habit_logs l
      WHERE l.group_habit_id = s.habit_id AND l.user_id = m.user_id AND l.log_date = s.d
        AND l.completed IS NOT FALSE
        AND (l.approval_status IS NULL OR l.approval_status IN ('approved', 'auto'))
    ) AS ok
    FROM m JOIN s ON s.d >= m.jd
  )
  SELECT (SELECT count(*)::int FROM m),
         count(*),
         count(*) FILTER (WHERE ok),
         count(*) FILTER (WHERE d = p_to),
         count(*) FILTER (WHERE ok AND d = p_to)
  FROM p;
$$;
REVOKE EXECUTE ON FUNCTION public._class_completion(uuid, date, date) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Maktab: yaratish, nom, kod, o'chirish (faqat egasi)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_institution(p_name text)
RETURNS institutions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row institutions;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF char_length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'invalid_name';
  END IF;
  IF (SELECT count(*) FROM institutions WHERE owner_id = v_uid) >= 3 THEN
    RAISE EXCEPTION 'institution_limit';
  END IF;
  INSERT INTO institutions (name, owner_id, code)
  VALUES (btrim(p_name), v_uid, _new_institution_code())
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_institution(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.create_institution(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.rename_institution(p_id uuid, p_name text)
RETURNS institutions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row institutions;
BEGIN
  IF char_length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'invalid_name';
  END IF;
  UPDATE institutions SET name = btrim(p_name)
  WHERE id = p_id AND owner_id = auth.uid()
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'not_institution_owner';
  END IF;
  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.rename_institution(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.rename_institution(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reset_institution_code(p_id uuid)
RETURNS institutions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row institutions;
BEGIN
  UPDATE institutions SET code = _new_institution_code()
  WHERE id = p_id AND owner_id = auth.uid()
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'not_institution_owner';
  END IF;
  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.reset_institution_code(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.reset_institution_code(uuid) TO authenticated;

-- Sinflar o'chmaydi — faqat maktabdan uziladi (ON DELETE SET NULL)
CREATE OR REPLACE FUNCTION public.delete_institution(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM institutions WHERE id = p_id AND owner_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_institution_owner';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.delete_institution(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.delete_institution(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- Sinfni ulash / uzish
-- ----------------------------------------------------------------------------
-- Noto'g'ri kod xato emas — holat ('invalid'), shunda urinish saqlanadi.
CREATE OR REPLACE FUNCTION public.attach_class_to_institution(p_group_id uuid, p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(COALESCE(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_group groups;
  v_inst institutions;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF NOT is_group_admin(p_group_id, v_uid) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  SELECT * INTO v_group FROM groups WHERE id = p_group_id FOR UPDATE;
  IF v_group.kind IS DISTINCT FROM 'class' THEN
    RAISE EXCEPTION 'not_class';
  END IF;
  IF (SELECT count(*) FROM institution_code_attempts WHERE user_id = v_uid AND at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'too_many_attempts';
  END IF;

  SELECT * INTO v_inst FROM institutions WHERE code = v_code;
  IF v_inst.id IS NULL THEN
    INSERT INTO institution_code_attempts (user_id) VALUES (v_uid);
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  IF v_group.institution_id = v_inst.id THEN
    RETURN jsonb_build_object('status', 'attached', 'institution', jsonb_build_object('id', v_inst.id, 'name', v_inst.name));
  END IF;
  IF (SELECT count(*) FROM groups WHERE institution_id = v_inst.id) >= 200 THEN
    RAISE EXCEPTION 'school_full';
  END IF;

  UPDATE groups SET institution_id = v_inst.id WHERE id = p_group_id;

  IF v_inst.owner_id <> v_uid THEN
    INSERT INTO notifications (user_id, title, body, type, link)
    VALUES (v_inst.owner_id, v_inst.name, v_group.name, 'school_class_joined', 'school');
  END IF;

  RETURN jsonb_build_object('status', 'attached', 'institution', jsonb_build_object('id', v_inst.id, 'name', v_inst.name));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.attach_class_to_institution(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.attach_class_to_institution(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.detach_class_from_institution(p_group_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE groups g SET institution_id = NULL
  WHERE g.id = p_group_id AND g.institution_id IS NOT NULL
    AND (is_group_admin(g.id, auth.uid())
         OR EXISTS (SELECT 1 FROM institutions i WHERE i.id = g.institution_id AND i.owner_id = auth.uid()));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.detach_class_from_institution(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.detach_class_from_institution(uuid) TO authenticated;

-- Sinf sardori uchun: sinf qaysi maktabga ulangan
CREATE OR REPLACE FUNCTION public.group_institution(p_group_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  SELECT jsonb_build_object('id', i.id, 'name', i.name) INTO v
  FROM groups g JOIN institutions i ON i.id = g.institution_id
  WHERE g.id = p_group_id;
  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.group_institution(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.group_institution(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- Ro'yxat va reyting
-- ----------------------------------------------------------------------------
-- Men ko'ra oladigan maktablar: o'zimniki (kod bilan) va sinfim ulanganlari
CREATE OR REPLACE FUNCTION public.my_institutions()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(x ORDER BY x->>'name'), '[]'::jsonb)
  FROM (
    SELECT jsonb_build_object(
      'id', i.id, 'name', i.name,
      'is_owner', i.owner_id = auth.uid(),
      'code', CASE WHEN i.owner_id = auth.uid() THEN i.code END,
      'classes', (SELECT count(*) FROM groups g WHERE g.institution_id = i.id AND g.kind = 'class')
    ) AS x
    FROM institutions i
    WHERE i.owner_id = auth.uid()
       OR EXISTS (SELECT 1 FROM groups g WHERE g.institution_id = i.id AND g.kind = 'class' AND is_group_admin(g.id, auth.uid()))
  ) s;
$$;
REVOKE EXECUTE ON FUNCTION public.my_institutions() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.my_institutions() TO authenticated;

CREATE OR REPLACE FUNCTION public.institution_overview(p_id uuid, p_days integer DEFAULT 7)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_inst institutions;
  v_to date := tashkent_today();
  v_from date := tashkent_today() - (LEAST(GREATEST(COALESCE(p_days, 7), 1), 30) - 1);
BEGIN
  SELECT * INTO v_inst FROM institutions WHERE id = p_id;
  IF v_inst.id IS NULL OR NOT (
       v_inst.owner_id = v_uid
       OR EXISTS (SELECT 1 FROM groups g WHERE g.institution_id = p_id AND g.kind = 'class' AND is_group_admin(g.id, v_uid))) THEN
    RAISE EXCEPTION 'not_institution_member';
  END IF;

  RETURN jsonb_build_object(
    'id', v_inst.id,
    'name', v_inst.name,
    'is_owner', v_inst.owner_id = v_uid,
    'code', CASE WHEN v_inst.owner_id = v_uid THEN v_inst.code END,
    'from', v_from,
    'today', v_to,
    'classes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'group_id', g.id,
        'name', g.name,
        'mine', is_group_admin(g.id, v_uid),
        'members', c.members,
        'planned', c.planned,
        'done', c.done,
        'today_planned', c.today_planned,
        'today_done', c.today_done
      ) ORDER BY g.name)
      FROM groups g CROSS JOIN LATERAL _class_completion(g.id, v_from, v_to) c
      WHERE g.institution_id = p_id AND g.kind = 'class'), '[]'::jsonb)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.institution_overview(uuid, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.institution_overview(uuid, integer) TO authenticated;

COMMIT;
