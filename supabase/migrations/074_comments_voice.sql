-- ============================================================================
-- 074: Izohlar va ovozli isbot — G12 (docs/groups-vision-2026-12.md, A7, B7)
-- ============================================================================
--   * Izohlar (A7): lentadagi tasdiqlangan bajarilishga 1–140 belgilik izoh.
--     Erkin chat emas: bitta bajarilishga bir kishidan 5 tagacha, kuniga
--     50 tagacha. Bajarilish egasiga xabar (bir izohlovchidan bir marta).
--     Muallif yoki sardor o'chiradi. Shikoyat: sardor shikoyati yoki 2 ta
--     a'zo shikoyati izohni yashiradi; birinchi shikoyatda sardorlarga xabar.
--     Yashirilgan izohni faqat muallif va sardorlar ko'radi; sardor qaytaradi.
--   * Ovozli isbot (B7): 1–90 soniyalik yozuv (group-proofs bucket'ida, rasm
--     bilan bir xil papka va 14 kunlik tozalash). Odatga "ovoz talab
--     qilinsin" qo'yiladi ('voice_required'); taymer/Health bilan
--     tasdiqlansa talab qilinmaydi.
--
-- 073 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Ustunlar va bucket
-- ----------------------------------------------------------------------------
ALTER TABLE group_habits ADD COLUMN IF NOT EXISTS require_voice boolean NOT NULL DEFAULT false;
ALTER TABLE group_habit_logs ADD COLUMN IF NOT EXISTS voice_path text;
ALTER TABLE group_habit_logs ADD COLUMN IF NOT EXISTS voice_seconds integer;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage')
     AND EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'storage' AND tablename = 'buckets') THEN
    UPDATE storage.buckets
    SET allowed_mime_types = ARRAY['image/jpeg', 'image/webp', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/mpeg']
    WHERE id = 'group-proofs';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Odat yaratish / tahrirlash: "ovoz talab qilinsin"
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text);
CREATE OR REPLACE FUNCTION public.create_group_habit(
  p_group_id uuid, p_name text, p_emoji text, p_type text, p_target_value integer, p_unit text,
  p_approval_mode text DEFAULT NULL, p_require_photo boolean DEFAULT NULL, p_days integer[] DEFAULT NULL,
  p_auto_check text DEFAULT NULL, p_require_voice boolean DEFAULT NULL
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
  IF NOT _valid_auto_check(p_auto_check, p_type, p_target_value) THEN
    RAISE EXCEPTION 'invalid_auto_check';
  END IF;

  INSERT INTO group_habits(group_id, name, emoji, type, target_value, unit, approval_mode, require_photo, days_of_week, auto_check, require_voice)
  VALUES (p_group_id, p_name, p_emoji, COALESCE(p_type, 'positive'), COALESCE(p_target_value, 1), COALESCE(p_unit, ''),
          COALESCE(p_approval_mode, 'admin'), COALESCE(p_require_photo, false), _normalize_days(p_days),
          COALESCE(p_auto_check, 'none'), COALESCE(p_require_voice, false))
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
REVOKE EXECUTE ON FUNCTION public.create_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text, boolean) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.create_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text, boolean) TO authenticated;

DROP FUNCTION IF EXISTS public.update_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text);
CREATE OR REPLACE FUNCTION public.update_group_habit(
  p_habit_id uuid, p_name text, p_emoji text, p_type text, p_target_value integer, p_unit text,
  p_approval_mode text DEFAULT NULL, p_require_photo boolean DEFAULT NULL, p_days integer[] DEFAULT NULL,
  p_auto_check text DEFAULT NULL, p_require_voice boolean DEFAULT NULL
)
RETURNS group_habits
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
  v_old_check text;
  v_check text;
  v_habit group_habits;
BEGIN
  SELECT group_id, auto_check INTO v_group_id, v_old_check FROM group_habits WHERE id = p_habit_id AND archived_at IS NULL;
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'Odat topilmadi';
  END IF;
  IF NOT is_group_admin(v_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Faqat sardor yoki admin tahrirlay oladi';
  END IF;
  IF p_approval_mode IS NOT NULL AND p_approval_mode NOT IN ('admin', 'peer', 'auto') THEN
    RAISE EXCEPTION 'invalid_mode';
  END IF;
  IF p_auto_check IS NOT NULL THEN
    IF NOT _valid_auto_check(p_auto_check, p_type, p_target_value) THEN
      RAISE EXCEPTION 'invalid_auto_check';
    END IF;
    v_check := p_auto_check;
  ELSE
    -- Eski ilova: tekshiruvni bilmaydi — maqsad mos kelmay qolsa, o'chiriladi
    v_check := CASE WHEN _valid_auto_check(v_old_check, p_type, p_target_value) THEN v_old_check ELSE 'none' END;
  END IF;

  UPDATE group_habits
  SET name = p_name, emoji = p_emoji, type = COALESCE(p_type, 'positive'),
      target_value = COALESCE(p_target_value, 1), unit = COALESCE(p_unit, ''),
      approval_mode = COALESCE(p_approval_mode, approval_mode),
      require_photo = COALESCE(p_require_photo, require_photo),
      require_voice = COALESCE(p_require_voice, require_voice),
      days_of_week = CASE WHEN p_days IS NULL THEN days_of_week ELSE _normalize_days(p_days) END,
      auto_check = v_check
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
REVOKE EXECUTE ON FUNCTION public.update_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text, boolean) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.update_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text, boolean) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Belgilash: ovozli isbot
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.log_group_habit(uuid, uuid, date, boolean, integer, text, text, uuid, integer);
CREATE OR REPLACE FUNCTION public.log_group_habit(
  p_group_habit_id uuid,
  p_group_id uuid,
  p_log_date date,
  p_completed boolean,
  p_reps integer,
  p_proof_note text,
  p_proof_path text DEFAULT NULL,
  p_timer_id uuid DEFAULT NULL,
  p_metric integer DEFAULT NULL,
  p_voice_path text DEFAULT NULL,
  p_voice_seconds integer DEFAULT NULL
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
  v_voice text := NULLIF(btrim(COALESCE(p_voice_path, '')), '');
  v_voice_sec integer;
  v_done boolean := COALESCE(p_completed, false);
  v_timer group_timer_sessions;
  v_source text;
  v_status text := 'pending';
  v_metric integer;
  v_stats RECORD;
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

  IF v_done THEN
    IF NOT (extract(isodow FROM p_log_date)::int = ANY (v_habit.days_of_week)) THEN
      RAISE EXCEPTION 'not_scheduled';
    END IF;
    -- Rasm faqat o'z papkasidan (<guruh>/<men>/...)
    IF v_path IS NOT NULL AND (length(v_path) > 300 OR v_path NOT LIKE p_group_id::text || '/' || v_uid::text || '/%' OR v_path LIKE '%..%') THEN
      RAISE EXCEPTION 'invalid_proof';
    END IF;
    -- Ovozli isbot: o'z papkasidan, audio fayl, 1–90 soniya
    IF v_voice IS NOT NULL THEN
      IF length(v_voice) > 300 OR v_voice NOT LIKE p_group_id::text || '/' || v_uid::text || '/%' OR v_voice LIKE '%..%'
         OR v_voice !~ '\.(webm|ogg|m4a|mp4|aac)$'
         OR p_voice_seconds IS NULL OR p_voice_seconds NOT BETWEEN 1 AND 90 THEN
        RAISE EXCEPTION 'invalid_voice';
      END IF;
      v_voice_sec := p_voice_seconds;
    END IF;

    -- Taymer: seans o'ziniki, shu odat va kun uchun, ishlatilmagan, vaqti o'tgan
    IF p_timer_id IS NOT NULL THEN
      SELECT * INTO v_timer FROM group_timer_sessions
      WHERE id = p_timer_id AND user_id = v_uid AND group_habit_id = p_group_habit_id AND used_at IS NULL
      FOR UPDATE;
      IF v_timer.id IS NULL OR v_habit.auto_check <> 'timer' OR v_timer.log_date <> p_log_date THEN
        RAISE EXCEPTION 'invalid_timer';
      END IF;
      IF now() < v_timer.started_at + make_interval(mins => v_habit.target_value) - interval '5 seconds' THEN
        RAISE EXCEPTION 'timer_not_done';
      END IF;
      v_source := 'timer';
    -- Health Connect: faqat bugun uchun, qiymat maqsadga yetgan bo'lsa
    ELSIF p_metric IS NOT NULL AND v_habit.auto_check IN ('steps', 'sleep') THEN
      v_metric := LEAST(GREATEST(p_metric, 0), 1000000);
      IF p_log_date = tashkent_today()
         AND v_metric >= (CASE v_habit.auto_check WHEN 'steps' THEN v_habit.target_value ELSE v_habit.target_value * 60 END) THEN
        v_source := 'health';
      END IF;
    END IF;

    IF v_habit.require_photo AND v_path IS NULL AND v_source IS NULL THEN
      RAISE EXCEPTION 'photo_required';
    END IF;
    IF v_habit.require_voice AND v_voice IS NULL AND v_source IS NULL THEN
      RAISE EXCEPTION 'voice_required';
    END IF;

    IF is_group_admin(p_group_id, v_uid) OR v_habit.approval_mode = 'auto' OR v_source IS NOT NULL THEN
      -- Sardor o'zini tekshirmaydi; "auto" odat va taymer/Health — darhol
      v_status := 'auto';
    ELSIF EXISTS (SELECT 1 FROM groups WHERE id = p_group_id AND trust_auto) THEN
      SELECT * INTO v_stats FROM _trust_stats(p_group_id, v_uid);
      IF _trusted(v_stats.good, v_stats.bad, v_stats.last_reject) THEN
        IF _spot_roll(_group_salt(p_group_id), p_group_habit_id, v_uid, p_log_date) < 15 THEN
          v_source := 'spot';
        ELSE
          v_status := 'auto';
          v_source := 'trust';
        END IF;
      END IF;
    END IF;
  END IF;

  INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, reps, proof_note, proof_path,
                                approval_status, approved_by, approved_at, verify_source, metric_value,
                                voice_path, voice_seconds)
  VALUES (p_group_habit_id, p_group_id, v_uid, p_log_date, p_completed, GREATEST(1, COALESCE(p_reps, 1)), p_proof_note, v_path,
          v_status,
          CASE WHEN v_status = 'auto' THEN v_uid END,
          CASE WHEN v_status = 'auto' THEN now() END,
          v_source, v_metric,
          CASE WHEN v_done THEN v_voice END, CASE WHEN v_done THEN v_voice_sec END)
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
    verify_source = EXCLUDED.verify_source,
    metric_value = EXCLUDED.metric_value,
    voice_path = EXCLUDED.voice_path,
    voice_seconds = EXCLUDED.voice_seconds,
    reject_reason = NULL
  RETURNING * INTO v_row;

  IF v_source = 'timer' THEN
    UPDATE group_timer_sessions SET used_at = now() WHERE id = v_timer.id;
  END IF;

  IF v_status = 'auto' THEN
    PERFORM _group_reward_on_approve(v_row.id);
  END IF;

  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.log_group_habit(uuid, uuid, date, boolean, integer, text, text, uuid, integer, text, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.log_group_habit(uuid, uuid, date, boolean, integer, text, text, uuid, integer, text, integer) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Izohlar
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_log_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  log_id uuid NOT NULL REFERENCES group_habit_logs(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 140),
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS group_log_comments_log_idx ON group_log_comments (log_id, created_at);
CREATE INDEX IF NOT EXISTS group_log_comments_user_idx ON group_log_comments (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS group_comment_reports (
  comment_id uuid NOT NULL REFERENCES group_log_comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

ALTER TABLE group_log_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS group_log_comments_select ON group_log_comments;
CREATE POLICY group_log_comments_select ON group_log_comments
  FOR SELECT USING (
    is_group_member(group_id, auth.uid())
    AND (NOT hidden OR user_id = auth.uid() OR is_group_admin(group_id, auth.uid()))
  );
REVOKE INSERT, UPDATE, DELETE ON group_log_comments FROM anon, authenticated;

ALTER TABLE group_comment_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS group_comment_reports_select ON group_comment_reports;
CREATE POLICY group_comment_reports_select ON group_comment_reports
  FOR SELECT USING (user_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON group_comment_reports FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.add_group_comment(p_log_id uuid, p_body text)
RETURNS group_log_comments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_body text := btrim(regexp_replace(COALESCE(p_body, ''), '\s+', ' ', 'g'));
  v_log group_habit_logs;
  v_row group_log_comments;
  v_first boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND COALESCE(is_banned, false)) THEN
    RAISE EXCEPTION 'banned';
  END IF;
  IF char_length(v_body) NOT BETWEEN 1 AND 140 THEN
    RAISE EXCEPTION 'invalid_comment';
  END IF;
  SELECT * INTO v_log FROM group_habit_logs WHERE id = p_log_id;
  IF v_log.id IS NULL THEN
    RAISE EXCEPTION 'log_not_found';
  END IF;
  IF NOT is_group_member(v_log.group_id, v_uid) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  IF v_log.completed IS FALSE OR NOT (v_log.approval_status IS NULL OR v_log.approval_status IN ('approved', 'auto')) THEN
    RAISE EXCEPTION 'log_not_approved';
  END IF;
  -- Erkin chat emas: bir bajarilishga 5 ta, kuniga 50 ta
  IF (SELECT count(*) FROM group_log_comments WHERE log_id = p_log_id AND user_id = v_uid) >= 5
     OR (SELECT count(*) FROM group_log_comments WHERE user_id = v_uid AND created_at > now() - interval '1 day') >= 50 THEN
    RAISE EXCEPTION 'comment_limit';
  END IF;

  v_first := NOT EXISTS (SELECT 1 FROM group_log_comments WHERE log_id = p_log_id AND user_id = v_uid);
  INSERT INTO group_log_comments (log_id, group_id, user_id, body)
  VALUES (p_log_id, v_log.group_id, v_uid, v_body)
  RETURNING * INTO v_row;

  -- Egasiga xabar: bir izohlovchidan bir marta (matnsiz — faqat kim)
  IF v_first AND v_log.user_id <> v_uid THEN
    INSERT INTO notifications (user_id, title, body, type, link)
    SELECT v_log.user_id, g.name, _public_name(v_uid), 'group_comment', 'groups/' || g.id
    FROM groups g WHERE g.id = v_log.group_id;
  END IF;
  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.add_group_comment(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.add_group_comment(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_group_comment(p_comment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_c group_log_comments;
BEGIN
  SELECT * INTO v_c FROM group_log_comments WHERE id = p_comment_id;
  IF v_c.id IS NULL THEN
    RAISE EXCEPTION 'comment_not_found';
  END IF;
  IF v_c.user_id <> auth.uid() AND NOT is_group_admin(v_c.group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  DELETE FROM group_log_comments WHERE id = p_comment_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.delete_group_comment(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.delete_group_comment(uuid) TO authenticated;

-- Shikoyat: sardorniki yoki 2 ta a'zoniki — yashiriladi. Qaytaradi: yashirildimi
CREATE OR REPLACE FUNCTION public.report_group_comment(p_comment_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_c group_log_comments;
  v_count int;
  v_new int;
  v_hidden boolean;
BEGIN
  SELECT * INTO v_c FROM group_log_comments WHERE id = p_comment_id;
  IF v_c.id IS NULL OR NOT is_group_member(v_c.group_id, v_uid) THEN
    RAISE EXCEPTION 'comment_not_found';
  END IF;
  IF v_c.user_id = v_uid THEN
    RAISE EXCEPTION 'cannot_report_own';
  END IF;

  INSERT INTO group_comment_reports (comment_id, user_id) VALUES (p_comment_id, v_uid)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;
  SELECT count(*) INTO v_count FROM group_comment_reports WHERE comment_id = p_comment_id;

  v_hidden := v_c.hidden OR v_count >= 2 OR is_group_admin(v_c.group_id, v_uid);
  IF v_hidden AND NOT v_c.hidden THEN
    UPDATE group_log_comments SET hidden = true WHERE id = p_comment_id;
  END IF;

  -- Birinchi shikoyat — sardorlarga (shikoyatchi sardor bo'lmasa)
  IF v_new = 1 AND v_count = 1 AND NOT is_group_admin(v_c.group_id, v_uid) THEN
    INSERT INTO notifications (user_id, title, body, type, link)
    SELECT gm.user_id, g.name, _public_name(v_c.user_id), 'group_comment_report', 'groups/' || g.id
    FROM group_members gm JOIN groups g ON g.id = gm.group_id
    WHERE gm.group_id = v_c.group_id AND (gm.role = 'admin' OR gm.user_id = g.admin_id);
  END IF;
  RETURN v_hidden;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.report_group_comment(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.report_group_comment(uuid) TO authenticated;

-- Sardor yashirilgan izohni qaytaradi (shikoyatlar o'chiriladi)
CREATE OR REPLACE FUNCTION public.restore_group_comment(p_comment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group uuid;
BEGIN
  SELECT group_id INTO v_group FROM group_log_comments WHERE id = p_comment_id;
  IF v_group IS NULL THEN
    RAISE EXCEPTION 'comment_not_found';
  END IF;
  IF NOT is_group_admin(v_group, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  UPDATE group_log_comments SET hidden = false WHERE id = p_comment_id;
  DELETE FROM group_comment_reports WHERE comment_id = p_comment_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.restore_group_comment(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.restore_group_comment(uuid) TO authenticated;

-- Realtime — ochiq lentada yangi izoh darhol ko'rinadi
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'group_log_comments'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE group_log_comments;
  END IF;
END $$;

COMMIT;
