-- ============================================================================
-- 071: Avtomatik tekshiruv — G9 (docs/groups-vision-2026-12.md)
-- ============================================================================
--   * Ishonch bali (B4): a'zoning shu guruhdagi oxirgi 60 kunlik natijasi —
--     tasdiqlangan (+ taymer / Health Connect / ishonch bilan o'tgan) va rad
--     etilgan belgilashlar. Kamida 10 ta yaxshi, 90%+ va oxirgi 14 kunda rad
--     etilmagan a'zo — "ishonchli". Sardor guruhda "ishonch rejimi"ni yoqsa,
--     ishonchli a'zolarning belgilashlari darhol hisoblanadi.
--   * Tasodifiy tekshiruv (B5): ishonchli a'zo belgilashlarining ~15% baribir
--     sardorga boradi ('spot'). Tanlov oldindan bilinmaydi (guruhning yashirin
--     tuzi bilan xesh) va qayta belgilab "qayta tashlab" bo'lmaydi (xesh
--     odat + a'zo + sana bo'yicha — natija doim bir xil).
--   * Taymer (B6): odatga "taymer" tekshiruvi qo'yilsa, a'zo ilovada taymerni
--     boshlaydi; boshlanish vaqti serverda yoziladi. Maqsad daqiqasi o'tmasdan
--     taymer bilan belgilab bo'lmaydi ('timer_not_done'). O'tgach — darhol
--     hisoblanadi.
--   * Health Connect (C): "qadamlar" / "uyqu" tekshiruvi — ilova telefondan
--     o'qigan qiymat maqsadga yetsa, darhol hisoblanadi. Qiymat qurilmadan
--     keladi (server tekshira olmaydi) — rasm/sardor tasdig'idan yengilroq,
--     lekin qo'lda "bajardim" deyishdan ishonchliroq.
--
-- Taymer yoki Health Connect bo'lmasa (veb, ruxsat yo'q) — odatdagi usul
-- (sardor / a'zolar / rasm) ishlaydi. Eski ilova versiyalari ishlashda davom
-- etadi: yangi parametrlar ixtiyoriy.
--
-- 070 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Ustunlar
-- ----------------------------------------------------------------------------
ALTER TABLE groups ADD COLUMN IF NOT EXISTS trust_auto boolean NOT NULL DEFAULT false;
ALTER TABLE group_habits ADD COLUMN IF NOT EXISTS auto_check text NOT NULL DEFAULT 'none';
-- NULL — oddiy; 'trust' — ishonch bilan o'tdi; 'spot' — tasodifiy tekshiruvga
-- tushdi; 'timer' — taymer; 'health' — Health Connect
ALTER TABLE group_habit_logs ADD COLUMN IF NOT EXISTS verify_source text;
ALTER TABLE group_habit_logs ADD COLUMN IF NOT EXISTS metric_value integer;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'group_habits_auto_check_check') THEN
    ALTER TABLE group_habits ADD CONSTRAINT group_habits_auto_check_check CHECK (auto_check IN ('none', 'timer', 'steps', 'sleep'));
  END IF;
END $$;

-- Taymer: maqsad daqiqalarda (1–240); qadamlar: 100–100000; uyqu: soat (1–14)
CREATE OR REPLACE FUNCTION public._valid_auto_check(p_check text, p_type text, p_target integer)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE COALESCE(p_check, 'none')
    WHEN 'none'  THEN true
    WHEN 'timer' THEN COALESCE(p_type, 'positive') = 'positive' AND COALESCE(p_target, 1) BETWEEN 1 AND 240
    WHEN 'steps' THEN COALESCE(p_type, 'positive') = 'positive' AND COALESCE(p_target, 1) BETWEEN 100 AND 100000
    WHEN 'sleep' THEN COALESCE(p_type, 'positive') = 'positive' AND COALESCE(p_target, 1) BETWEEN 1 AND 14
    ELSE false
  END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Guruhning yashirin tuzi (tasodifiy tekshiruv oldindan bilinmasin)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_secrets (
  group_id uuid PRIMARY KEY REFERENCES groups(id) ON DELETE CASCADE,
  salt uuid NOT NULL DEFAULT gen_random_uuid()
);
ALTER TABLE group_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON group_secrets FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._group_salt(p_group_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_salt uuid;
BEGIN
  INSERT INTO group_secrets (group_id) VALUES (p_group_id) ON CONFLICT (group_id) DO NOTHING;
  SELECT salt INTO v_salt FROM group_secrets WHERE group_id = p_group_id;
  RETURN v_salt;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._group_salt(uuid) FROM PUBLIC, anon, authenticated;

-- 0..99 — bir xil kirishga doim bir xil
CREATE OR REPLACE FUNCTION public._spot_roll(p_salt uuid, p_habit uuid, p_uid uuid, p_date date)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT (('x' || substr(md5(p_salt::text || ':' || p_habit::text || ':' || p_uid::text || ':' || p_date::text), 1, 7))::bit(28)::int) % 100;
$$;
REVOKE EXECUTE ON FUNCTION public._spot_roll(uuid, uuid, uuid, date) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Ishonch bali
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._trust_stats(p_group_id uuid, p_uid uuid)
RETURNS TABLE(good integer, bad integer, last_reject date)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    count(*) FILTER (WHERE approval_status = 'approved'
                        OR (approval_status = 'auto' AND verify_source IN ('trust', 'timer', 'health')))::int,
    count(*) FILTER (WHERE approval_status = 'rejected')::int,
    max(log_date) FILTER (WHERE approval_status = 'rejected')
  FROM group_habit_logs
  WHERE group_id = p_group_id AND user_id = p_uid AND COALESCE(completed, false)
    AND log_date >= tashkent_today() - 60;
$$;
REVOKE EXECUTE ON FUNCTION public._trust_stats(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._trusted(p_good integer, p_bad integer, p_last_reject date)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT p_good >= 10 AND p_good >= 9 * p_bad
     AND (p_last_reject IS NULL OR p_last_reject < tashkent_today() - 14);
$$;

-- Sardor: hamma a'zolar; oddiy a'zo: faqat o'zi
CREATE OR REPLACE FUNCTION public.get_group_trust(p_group_id uuid)
RETURNS TABLE(user_id uuid, good integer, bad integer, trusted boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT is_group_member(p_group_id, v_uid) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  RETURN QUERY
  SELECT m.user_id, s.good, s.bad, _trusted(s.good, s.bad, s.last_reject)
  FROM group_members m
  CROSS JOIN LATERAL _trust_stats(p_group_id, m.user_id) s
  WHERE m.group_id = p_group_id
    AND (m.user_id = v_uid OR is_group_admin(p_group_id, v_uid));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_group_trust(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_group_trust(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_group_trust_auto(p_group_id uuid, p_on boolean)
RETURNS groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group groups;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM groups WHERE id = p_group_id) THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  UPDATE groups SET trust_auto = COALESCE(p_on, false) WHERE id = p_group_id RETURNING * INTO v_group;
  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_group_trust_auto(uuid, boolean) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.set_group_trust_auto(uuid, boolean) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Taymer seanslari (boshlanish vaqti — server soati)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_timer_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_habit_id uuid NOT NULL REFERENCES group_habits(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  log_date date NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS group_timer_sessions_open_uq
  ON group_timer_sessions (group_habit_id, user_id, log_date) WHERE used_at IS NULL;
CREATE INDEX IF NOT EXISTS group_timer_sessions_user_idx ON group_timer_sessions (user_id, log_date);
ALTER TABLE group_timer_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON group_timer_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON group_timer_sessions TO authenticated;
DROP POLICY IF EXISTS "group_timer_sessions_select_own" ON group_timer_sessions;
CREATE POLICY "group_timer_sessions_select_own" ON group_timer_sessions FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Boshlaydi yoki ochiq seansni qaytaradi (ilova qayta ochilsa — davom etadi)
CREATE OR REPLACE FUNCTION public.start_group_timer(p_group_habit_id uuid)
RETURNS group_timer_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := tashkent_today();
  v_habit group_habits;
  v_row group_timer_sessions;
BEGIN
  SELECT * INTO v_habit FROM group_habits WHERE id = p_group_habit_id AND archived_at IS NULL;
  IF v_habit.id IS NULL THEN
    RAISE EXCEPTION 'habit_not_found';
  END IF;
  IF NOT is_group_member(v_habit.group_id, v_uid) THEN
    RAISE EXCEPTION 'not_group_member';
  END IF;
  IF v_habit.auto_check <> 'timer' THEN
    RAISE EXCEPTION 'invalid_timer';
  END IF;
  IF NOT (extract(isodow FROM v_today)::int = ANY (v_habit.days_of_week)) THEN
    RAISE EXCEPTION 'not_scheduled';
  END IF;
  IF EXISTS (
    SELECT 1 FROM group_habit_logs
    WHERE group_habit_id = p_group_habit_id AND user_id = v_uid AND log_date = v_today
      AND COALESCE(completed, false) AND COALESCE(approval_status, 'approved') <> 'rejected'
  ) THEN
    RAISE EXCEPTION 'already_done';
  END IF;

  SELECT * INTO v_row FROM group_timer_sessions
  WHERE group_habit_id = p_group_habit_id AND user_id = v_uid AND log_date = v_today AND used_at IS NULL;
  IF v_row.id IS NOT NULL THEN
    RETURN v_row;
  END IF;

  IF (SELECT count(*) FROM group_timer_sessions WHERE user_id = v_uid AND log_date = v_today) >= 50 THEN
    RAISE EXCEPTION 'timer_limit';
  END IF;
  DELETE FROM group_timer_sessions WHERE user_id = v_uid AND log_date < v_today - 7;

  INSERT INTO group_timer_sessions (group_habit_id, group_id, user_id, log_date)
  VALUES (p_group_habit_id, v_habit.group_id, v_uid, v_today)
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.start_group_timer(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.start_group_timer(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_group_timer(p_session_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM group_timer_sessions WHERE id = p_session_id AND user_id = auth.uid() AND used_at IS NULL;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_group_timer(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.cancel_group_timer(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Odat yaratish / tahrirlash: avtomatik tekshiruv turi
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[]);
CREATE OR REPLACE FUNCTION public.create_group_habit(
  p_group_id uuid, p_name text, p_emoji text, p_type text, p_target_value integer, p_unit text,
  p_approval_mode text DEFAULT NULL, p_require_photo boolean DEFAULT NULL, p_days integer[] DEFAULT NULL,
  p_auto_check text DEFAULT NULL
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

  INSERT INTO group_habits(group_id, name, emoji, type, target_value, unit, approval_mode, require_photo, days_of_week, auto_check)
  VALUES (p_group_id, p_name, p_emoji, COALESCE(p_type, 'positive'), COALESCE(p_target_value, 1), COALESCE(p_unit, ''),
          COALESCE(p_approval_mode, 'admin'), COALESCE(p_require_photo, false), _normalize_days(p_days),
          COALESCE(p_auto_check, 'none'))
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
REVOKE EXECUTE ON FUNCTION public.create_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.create_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text) TO authenticated;

DROP FUNCTION IF EXISTS public.update_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[]);
CREATE OR REPLACE FUNCTION public.update_group_habit(
  p_habit_id uuid, p_name text, p_emoji text, p_type text, p_target_value integer, p_unit text,
  p_approval_mode text DEFAULT NULL, p_require_photo boolean DEFAULT NULL, p_days integer[] DEFAULT NULL,
  p_auto_check text DEFAULT NULL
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
REVOKE EXECUTE ON FUNCTION public.update_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.update_group_habit(uuid, text, text, text, integer, text, text, boolean, integer[], text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. Belgilash: taymer, Health Connect, ishonch va tasodifiy tekshiruv
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.log_group_habit(uuid, uuid, date, boolean, integer, text, text);
CREATE OR REPLACE FUNCTION public.log_group_habit(
  p_group_habit_id uuid,
  p_group_id uuid,
  p_log_date date,
  p_completed boolean,
  p_reps integer,
  p_proof_note text,
  p_proof_path text DEFAULT NULL,
  p_timer_id uuid DEFAULT NULL,
  p_metric integer DEFAULT NULL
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
                                approval_status, approved_by, approved_at, verify_source, metric_value)
  VALUES (p_group_habit_id, p_group_id, v_uid, p_log_date, p_completed, GREATEST(1, COALESCE(p_reps, 1)), p_proof_note, v_path,
          v_status,
          CASE WHEN v_status = 'auto' THEN v_uid END,
          CASE WHEN v_status = 'auto' THEN now() END,
          v_source, v_metric)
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
REVOKE EXECUTE ON FUNCTION public.log_group_habit(uuid, uuid, date, boolean, integer, text, text, uuid, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.log_group_habit(uuid, uuid, date, boolean, integer, text, text, uuid, integer) TO authenticated;

COMMIT;
