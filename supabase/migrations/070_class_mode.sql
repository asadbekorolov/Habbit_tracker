-- ============================================================================
-- 070: Ta'lim rejimi — G8 (docs/groups-vision-2026-12.md)
-- ============================================================================
--   * Guruh turi (E1): 'friends' (standart) yoki 'class'. Sinfda sardor va
--     co-adminlar (o'qituvchilar) — kuzatuvchi: reytingda qatnashmaydi, guruh
--     odatlari ularning shaxsiy ro'yxatiga qo'shilmaydi. "Sinf"ga o'tkazilganda
--     reyting "top-3" ga tushadi (agar "hammasi" bo'lsa) — sardor keyin
--     o'zgartirishi mumkin. Turni faqat egasi o'zgartiradi.
--   * Hammaga turtki (E3): sardor/co-admin bugun hali belgilamagan
--     a'zolarga bir bosishda eslatma yuboradi (kuniga 100 tagacha).
--   * Voyaga yetmaganlar himoyasi (E9): 16 yoshgacha (tug'ilgan sana yoki
--     yil bo'yicha) profil doim yopiq; Telegram aloqa so'rovi 16 yoshgacha
--     foydalanuvchiga yuborilmaydi va undan ham yuborilmaydi.
-- QR kod (E2), faolsizlik ogohlantirishi (E4) va odat shablonlari (E6) —
-- ilovada.
-- ============================================================================

BEGIN;

ALTER TABLE groups ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'friends';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'groups_kind_check') THEN
    ALTER TABLE groups ADD CONSTRAINT groups_kind_check CHECK (kind IN ('friends', 'class'));
  END IF;
END $$;

-- Sinfdagi kuzatuvchi (sardor yoki co-admin)
CREATE OR REPLACE FUNCTION public._is_class_observer(p_group_id uuid, p_uid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (SELECT 1 FROM groups WHERE id = p_group_id AND kind = 'class')
     AND is_group_admin(p_group_id, p_uid);
$$;
REVOKE EXECUTE ON FUNCTION public._is_class_observer(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Guruh turi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_group_kind(p_group_id uuid, p_kind text)
RETURNS groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group groups;
BEGIN
  SELECT * INTO v_group FROM groups WHERE id = p_group_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF v_group.admin_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'not_group_owner';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('friends', 'class') THEN
    RAISE EXCEPTION 'invalid_kind';
  END IF;
  IF v_group.kind = p_kind THEN
    RETURN v_group;
  END IF;

  UPDATE groups
  SET kind = p_kind,
      rating_mode = CASE WHEN p_kind = 'class' AND rating_mode = 'full' THEN 'top3' ELSE rating_mode END
  WHERE id = p_group_id
  RETURNING * INTO v_group;

  -- O'qituvchilarning guruh yaratgan shaxsiy nusxalari: sinfda — yashiriladi,
  -- do'stlar guruhiga qaytganda — (odat arxivlanmagan bo'lsa) qaytadi
  UPDATE habits h
  SET is_active = (p_kind = 'friends')
  FROM group_habit_links gl
  JOIN group_habits gh ON gh.id = gl.group_habit_id
  WHERE gl.habit_id = h.id
    AND gl.created_by_group
    AND gh.group_id = p_group_id
    AND gh.archived_at IS NULL
    AND is_group_admin(p_group_id, gl.user_id);

  RETURN v_group;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_group_kind(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.set_group_kind(uuid, text) TO authenticated;

-- Sinfga yangi odat qo'shilganda (yoki yangi o'qituvchi) — o'qituvchi nusxasi
-- darhol yashiriladi. Odat yaratish funksiyalarini qayta yozmaslik uchun trigger.
CREATE OR REPLACE FUNCTION public._class_observer_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
BEGIN
  IF NOT NEW.created_by_group THEN
    RETURN NEW;
  END IF;
  SELECT group_id INTO v_group_id FROM group_habits WHERE id = NEW.group_habit_id;
  IF v_group_id IS NOT NULL AND _is_class_observer(v_group_id, NEW.user_id) THEN
    UPDATE habits SET is_active = false WHERE id = NEW.habit_id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_class_observer_link ON group_habit_links;
CREATE TRIGGER trg_class_observer_link
  AFTER INSERT ON group_habit_links
  FOR EACH ROW EXECUTE FUNCTION public._class_observer_link();

-- Sinfda a'zo co-admin qilinsa — nusxalari yashiriladi; oddiy a'zoga
-- qaytarilsa — qaytadi
CREATE OR REPLACE FUNCTION public._class_role_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
     AND EXISTS (SELECT 1 FROM groups WHERE id = NEW.group_id AND kind = 'class') THEN
    UPDATE habits h
    SET is_active = NOT is_group_admin(NEW.group_id, NEW.user_id)
    FROM group_habit_links gl
    JOIN group_habits gh ON gh.id = gl.group_habit_id
    WHERE gl.habit_id = h.id
      AND gl.user_id = NEW.user_id
      AND gl.created_by_group
      AND gh.group_id = NEW.group_id
      AND gh.archived_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_class_role_changed ON group_members;
CREATE TRIGGER trg_class_role_changed
  AFTER UPDATE OF role ON group_members
  FOR EACH ROW EXECUTE FUNCTION public._class_role_changed();

-- ----------------------------------------------------------------------------
-- 2. Hammaga turtki
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.nudge_waiting(p_group_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := tashkent_today();
  v_group groups;
  v_left integer;
  v_sent integer := 0;
  v_target uuid;
BEGIN
  SELECT * INTO v_group FROM groups WHERE id = p_group_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, v_uid) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM group_habits
    WHERE group_id = p_group_id AND archived_at IS NULL
      AND extract(isodow FROM v_today)::int = ANY (days_of_week)
  ) THEN
    RAISE EXCEPTION 'nothing_today';
  END IF;

  v_left := 100 - (SELECT count(*) FROM group_nudges WHERE from_user = v_uid AND nudge_date = v_today);
  IF v_left <= 0 THEN
    RAISE EXCEPTION 'nudge_limit';
  END IF;

  FOR v_target IN
    SELECT gm.user_id
    FROM group_members gm
    WHERE gm.group_id = p_group_id
      AND gm.user_id <> v_uid
      AND NOT (v_group.kind = 'class' AND is_group_admin(p_group_id, gm.user_id))
      AND NOT EXISTS (
        SELECT 1 FROM group_habit_logs l
        WHERE l.group_id = p_group_id AND l.user_id = gm.user_id AND l.log_date = v_today
          AND COALESCE(l.completed, false) AND COALESCE(l.approval_status, 'approved') <> 'rejected'
      )
    ORDER BY gm.joined_at
  LOOP
    EXIT WHEN v_sent >= v_left;
    INSERT INTO group_nudges (group_id, from_user, to_user, nudge_date)
    VALUES (p_group_id, v_uid, v_target, v_today)
    ON CONFLICT (group_id, from_user, to_user, nudge_date) DO NOTHING;
    IF FOUND THEN
      INSERT INTO notifications (user_id, title, body, type, link)
      VALUES (v_target, v_group.name, _public_name(v_uid), 'group_nudge', 'groups/' || p_group_id);
      v_sent := v_sent + 1;
    END IF;
  END LOOP;

  RETURN v_sent;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.nudge_waiting(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.nudge_waiting(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Voyaga yetmaganlar himoyasi (16 yoshgacha)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._is_minor_by(p_birth_date date, p_birth_year integer)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_birth_date IS NOT NULL THEN p_birth_date > (tashkent_today() - interval '16 years')::date
    WHEN p_birth_year IS NOT NULL THEN extract(year FROM tashkent_today())::int - p_birth_year < 16
    ELSE false
  END;
$$;

CREATE OR REPLACE FUNCTION public._is_minor(p_uid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT COALESCE((SELECT _is_minor_by(birth_date, birth_year) FROM profiles WHERE id = p_uid), false);
$$;
REVOKE EXECUTE ON FUNCTION public._is_minor(uuid) FROM PUBLIC, anon, authenticated;

-- Profil yopiq bo'lib qoladi (foydalanuvchi ochiq qila olmaydi)
CREATE OR REPLACE FUNCTION public._minor_profile_private()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF _is_minor_by(NEW.birth_date, NEW.birth_year) THEN
    NEW.profile_private := true;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_minor_profile_private ON profiles;
CREATE TRIGGER trg_minor_profile_private
  BEFORE INSERT OR UPDATE OF birth_date, birth_year, profile_private ON profiles
  FOR EACH ROW EXECUTE FUNCTION public._minor_profile_private();

UPDATE profiles SET profile_private = true
WHERE NOT profile_private AND _is_minor_by(birth_date, birth_year);

-- Telegram aloqa so'rovi: 16 yoshgacha bilan yo'q (yangi so'rov ham, eski
-- so'rovni tasdiqlash ham). Rad etish mumkin.
CREATE OR REPLACE FUNCTION public._telegram_request_minor_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.status, 'pending') IN ('pending', 'approved') AND (_is_minor(NEW.requester_id) OR _is_minor(NEW.target_id)) THEN
    RAISE EXCEPTION 'minor_protected';
  END IF;
  RETURN NEW;
END;
$$;
DO $$
BEGIN
  IF to_regclass('public.telegram_requests') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_telegram_request_minor_guard ON telegram_requests';
    EXECUTE 'CREATE TRIGGER trg_telegram_request_minor_guard BEFORE INSERT OR UPDATE ON telegram_requests
             FOR EACH ROW EXECUTE FUNCTION public._telegram_request_minor_guard()';
  END IF;
END $$;

COMMIT;
