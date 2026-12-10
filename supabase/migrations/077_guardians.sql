-- ============================================================================
-- 077: Ota-ona ko'rinishi — G15 (docs/groups-vision-2026-12.md, E8)
-- ============================================================================
--   * Rozilik: o'quvchi o'zi bir martalik kod yaratadi (10 belgi, 48 soat)
--     va ota-onasiga beradi. Kodsiz hech kim farzand sifatida ulay olmaydi.
--   * Ota-ona kodni kiritadi → ulanish. O'quvchiga xabar boradi (kod
--     begonaga tushib qolsa — darhol ko'radi va uzadi). Ulanishni ikki
--     tomon ham istalgan payt uzadi.
--   * Ota-ona faqat o'z farzandining SINF guruhlaridagi (kind = 'class')
--     natijasini ko'radi: odatlar va farzandining belgilari. Boshqa
--     o'quvchilar, lenta, izohlar — yo'q. Do'stlar guruhlari — yo'q.
--   * Kod taxmin qilishdan himoya: noto'g'ri urinishlar kuniga 10 ta.
--   * Bir o'quvchiga 4 tagacha ota-ona, ota-onaga 10 tagacha farzand.
--
-- 076 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS guardian_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  guardian_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, guardian_id),
  CHECK (student_id <> guardian_id)
);
CREATE INDEX IF NOT EXISTS guardian_links_guardian_idx ON guardian_links (guardian_id);

CREATE TABLE IF NOT EXISTS guardian_invites (
  code text PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS guardian_invites_student_idx ON guardian_invites (student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS guardian_code_attempts (
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guardian_code_attempts_idx ON guardian_code_attempts (user_id, at DESC);

ALTER TABLE guardian_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS guardian_links_select ON guardian_links;
CREATE POLICY guardian_links_select ON guardian_links
  FOR SELECT USING (student_id = auth.uid() OR guardian_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON guardian_links FROM anon, authenticated;

ALTER TABLE guardian_invites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS guardian_invites_select ON guardian_invites;
CREATE POLICY guardian_invites_select ON guardian_invites FOR SELECT USING (student_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON guardian_invites FROM anon, authenticated;

ALTER TABLE guardian_code_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON guardian_code_attempts FROM anon, authenticated;

-- O'quvchi: yangi kod (eski ishlatilmagan kodlari bekor bo'ladi)
CREATE OR REPLACE FUNCTION public.create_guardian_invite()
RETURNS guardian_invites
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text;
  v_row guardian_invites;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF (SELECT count(*) FROM guardian_invites WHERE student_id = v_uid AND created_at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'invite_limit';
  END IF;
  IF (SELECT count(*) FROM guardian_links WHERE student_id = v_uid) >= 4 THEN
    RAISE EXCEPTION 'guardian_limit';
  END IF;

  UPDATE guardian_invites SET expires_at = now()
  WHERE student_id = v_uid AND used_at IS NULL AND expires_at > now();

  LOOP
    -- 10 belgi, 0-9A-F (gen_random_uuid — kriptografik tasodifiy)
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM guardian_invites WHERE code = v_code);
  END LOOP;

  INSERT INTO guardian_invites (code, student_id, expires_at)
  VALUES (v_code, v_uid, now() + interval '48 hours')
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_guardian_invite() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.create_guardian_invite() TO authenticated;

-- Ota-ona: kodni kiritadi. Noto'g'ri kod xato emas — holat ('invalid'),
-- shunda urinish yozuvi saqlanib qoladi (taxmin qilishdan himoya).
CREATE OR REPLACE FUNCTION public.accept_guardian_invite(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(COALESCE(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_inv guardian_invites;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF (SELECT count(*) FROM guardian_code_attempts WHERE user_id = v_uid AND at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'too_many_attempts';
  END IF;

  SELECT * INTO v_inv FROM guardian_invites WHERE code = v_code FOR UPDATE;
  IF v_inv.code IS NULL OR v_inv.used_at IS NOT NULL OR v_inv.expires_at <= now() THEN
    INSERT INTO guardian_code_attempts (user_id) VALUES (v_uid);
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  IF v_inv.student_id = v_uid THEN
    RETURN jsonb_build_object('status', 'self');
  END IF;
  IF EXISTS (SELECT 1 FROM guardian_links WHERE student_id = v_inv.student_id AND guardian_id = v_uid) THEN
    UPDATE guardian_invites SET used_at = now() WHERE code = v_code;
    RETURN jsonb_build_object('status', 'linked', 'student_id', v_inv.student_id);
  END IF;
  IF (SELECT count(*) FROM guardian_links WHERE student_id = v_inv.student_id) >= 4 THEN
    RAISE EXCEPTION 'guardian_limit';
  END IF;
  IF (SELECT count(*) FROM guardian_links WHERE guardian_id = v_uid) >= 10 THEN
    RAISE EXCEPTION 'children_limit';
  END IF;

  UPDATE guardian_invites SET used_at = now() WHERE code = v_code;
  INSERT INTO guardian_links (student_id, guardian_id) VALUES (v_inv.student_id, v_uid);

  -- O'quvchi biladi: kim ulandi (begona bo'lsa — uzadi)
  INSERT INTO notifications (user_id, title, body, type, link)
  VALUES (v_inv.student_id, 'IDROK', _public_name(v_uid), 'guardian_linked', 'family');

  RETURN jsonb_build_object('status', 'linked', 'student_id', v_inv.student_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.accept_guardian_invite(text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.accept_guardian_invite(text) TO authenticated;

-- Ikki tomon ham uza oladi
CREATE OR REPLACE FUNCTION public.remove_guardian_link(p_link_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM guardian_links
  WHERE id = p_link_id AND (student_id = auth.uid() OR guardian_id = auth.uid());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'link_not_found';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.remove_guardian_link(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.remove_guardian_link(uuid) TO authenticated;

-- Ikkala ro'yxat: {children: [...], guardians: [...]}
CREATE OR REPLACE FUNCTION public.my_guardian_links()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'children', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'link_id', l.id, 'user_id', l.student_id, 'name', _public_name(l.student_id),
        'avatar_color', p.avatar_color, 'avatar_url', p.avatar_url, 'since', l.created_at
      ) ORDER BY l.created_at)
      FROM guardian_links l JOIN profiles p ON p.id = l.student_id
      WHERE l.guardian_id = auth.uid()), '[]'::jsonb),
    'guardians', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'link_id', l.id, 'user_id', l.guardian_id, 'name', _public_name(l.guardian_id),
        'avatar_color', p.avatar_color, 'avatar_url', p.avatar_url, 'since', l.created_at
      ) ORDER BY l.created_at)
      FROM guardian_links l JOIN profiles p ON p.id = l.guardian_id
      WHERE l.student_id = auth.uid()), '[]'::jsonb)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.my_guardian_links() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.my_guardian_links() TO authenticated;

-- Farzandning sinf guruhlaridagi natijasi (oxirgi p_days kun, 1..60)
CREATE OR REPLACE FUNCTION public.guardian_child_report(p_student_id uuid, p_days integer DEFAULT 14)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from date := tashkent_today() - (LEAST(GREATEST(COALESCE(p_days, 14), 1), 60) - 1);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM guardian_links WHERE student_id = p_student_id AND guardian_id = auth.uid()) THEN
    RAISE EXCEPTION 'not_guardian';
  END IF;

  RETURN jsonb_build_object(
    'today', tashkent_today(),
    'from', v_from,
    'name', _public_name(p_student_id),
    'groups', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', g.id,
        'name', g.name,
        'joined_at', gm.joined_at,
        'habits', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', h.id, 'name', h.name, 'emoji', h.emoji, 'days_of_week', h.days_of_week,
            'created_at', h.created_at, 'archived_at', h.archived_at
          ) ORDER BY h.created_at)
          FROM group_habits h
          WHERE h.group_id = g.id AND (h.archived_at IS NULL OR h.archived_at::date >= v_from)), '[]'::jsonb),
        'logs', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'habit_id', l.group_habit_id, 'date', l.log_date,
            'status', CASE WHEN NOT COALESCE(l.completed, false) THEN 'undone'
                           ELSE COALESCE(l.approval_status, 'approved') END
          ))
          FROM group_habit_logs l
          WHERE l.group_id = g.id AND l.user_id = p_student_id AND l.log_date >= v_from), '[]'::jsonb)
      ) ORDER BY g.name)
      FROM group_members gm JOIN groups g ON g.id = gm.group_id
      WHERE gm.user_id = p_student_id AND g.kind = 'class'
        AND NOT is_group_admin(g.id, p_student_id)), '[]'::jsonb)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guardian_child_report(uuid, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.guardian_child_report(uuid, integer) TO authenticated;

COMMIT;
