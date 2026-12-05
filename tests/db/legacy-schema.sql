-- Migratsiya testlari uchun baza (tests/db/harness.mjs): Supabase muhitining
-- yaqinlashuvi + 047 dan oldingi public sxemaning soddalashtirilgan nusxasi.
-- Faqat PGlite testlarida ishlatiladi — haqiqiy bazaga QO'LLAMANG.
-- Minimal Supabase-like environment for testing migration 047.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Supabase default privileges
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE TABLE profiles (
  id uuid PRIMARY KEY,
  username text UNIQUE,
  display_name text,
  avatar_color text,
  avatar_url text,
  bio text,
  score integer NOT NULL DEFAULT 0,
  coins integer NOT NULL DEFAULT 0,
  total_xp integer NOT NULL DEFAULT 0,
  current_level integer NOT NULL DEFAULT 1,
  is_admin boolean NOT NULL DEFAULT false,
  is_banned boolean NOT NULL DEFAULT false,
  phone text,
  telegram_chat_id bigint,
  telegram_username text,
  telegram_private boolean NOT NULL DEFAULT false,
  instagram_username text,
  profile_private boolean NOT NULL DEFAULT false,
  active_frame text,
  username_glow boolean NOT NULL DEFAULT false,
  has_star boolean NOT NULL DEFAULT false,
  star_expires_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE habits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id),
  name text NOT NULL,
  emoji text DEFAULT 'x',
  type text NOT NULL,
  is_active boolean DEFAULT true,
  target_value integer DEFAULT 1,
  unit text NOT NULL DEFAULT '',
  created_at timestamptz DEFAULT now()
);
CREATE TABLE habit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  habit_id uuid REFERENCES habits(id),
  user_id uuid REFERENCES profiles(id),
  log_date date NOT NULL,
  completed boolean DEFAULT false,
  value integer DEFAULT 1,
  xp_awarded boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  UNIQUE (habit_id, user_id, log_date)
);
CREATE TABLE daily_quest_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  quest_id text NOT NULL,
  quest_date date NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, quest_id, quest_date)
);
CREATE TABLE coin_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id),
  item_id text NOT NULL,
  purchased_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE streak_freezes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id),
  freeze_date date
);
-- Guruh jadvallari: 003 audit ustunlari + 029/032/033 (prod'dagi holat)
CREATE TABLE groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, invite_code text, admin_id uuid,
  created_at timestamptz DEFAULT now(), telegram_link text);
CREATE TABLE group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid, role text DEFAULT 'member', joined_at timestamptz DEFAULT now(), UNIQUE (group_id, user_id));
CREATE TABLE group_habits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid, name text, emoji text,
  created_at timestamptz DEFAULT now(), type text DEFAULT 'positive', target_value integer NOT NULL DEFAULT 1,
  unit text NOT NULL DEFAULT '');
CREATE TABLE group_habit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_habit_id uuid, group_id uuid, user_id uuid,
  log_date date, completed boolean DEFAULT true, reps integer DEFAULT 1, created_at timestamptz DEFAULT now(),
  approval_status text DEFAULT 'pending', approved_by uuid, approved_at timestamptz,
  proof_note text, reject_reason text, UNIQUE (group_habit_id, user_id, log_date));
CREATE TABLE group_habit_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_habit_id uuid, user_id uuid, habit_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (group_habit_id, user_id));
CREATE TABLE group_subteams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid, name text, emoji text, created_by uuid,
  created_at timestamptz DEFAULT now());
CREATE TABLE group_subteam_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subteam_id uuid, user_id uuid);
CREATE TABLE member_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_habit_id uuid, user_id uuid, group_id uuid,
  initial_target integer, current_target integer, review_interval_days integer, last_reviewed date,
  created_at timestamptz DEFAULT now());
CREATE TABLE group_weekly_winners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid, week_start date, user_id uuid,
  score integer, reward integer, created_at timestamptz DEFAULT now(), UNIQUE (group_id, week_start));
CREATE TABLE telegram_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requester_id uuid, target_id uuid,
  status text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
  UNIQUE (requester_id, target_id));
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, title text, body text, type text, link text);

-- RLS like 003
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_select ON profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY profiles_insert_own ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update_own ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
ALTER TABLE habit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY habit_logs_select ON habit_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY habit_logs_insert_own ON habit_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY habit_logs_update_own ON habit_logs FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY habit_logs_delete_own ON habit_logs FOR DELETE TO authenticated USING (auth.uid() = user_id);
ALTER TABLE coin_purchases ENABLE ROW LEVEL SECURITY;
CREATE POLICY coin_purchases_owner_all ON coin_purchases FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
ALTER TABLE habits ENABLE ROW LEVEL SECURITY;
CREATE POLICY habits_all ON habits FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Pre-existing functions (live DB / repo versions)
CREATE FUNCTION calculate_level(xp integer) RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN xp >= 3162 THEN 10 WHEN xp >= 283 THEN 2 ELSE 1 END $$;
CREATE FUNCTION is_group_admin(p_group_id uuid, p_uid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM groups g WHERE g.id = p_group_id AND g.admin_id = p_uid)
      OR EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = p_group_id AND gm.user_id = p_uid AND gm.role = 'admin') $$;
CREATE FUNCTION increment_coins(uid uuid, delta integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF uid IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'own only'; END IF;
  UPDATE profiles SET coins = GREATEST(0, COALESCE(coins, 0) + delta) WHERE id = uid;
END $$;
CREATE FUNCTION increment_score(uid uuid, delta integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF uid IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'own only'; END IF;
  UPDATE profiles SET score = GREATEST(0, COALESCE(score, 0) + delta) WHERE id = uid;
END $$;
CREATE FUNCTION spend_coins(uid uuid, price integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_balance integer;
BEGIN
  IF uid IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'own only'; END IF;
  UPDATE profiles SET coins = coins - price WHERE id = uid AND COALESCE(coins, 0) >= price RETURNING coins INTO new_balance;
  IF new_balance IS NULL THEN RAISE EXCEPTION 'Tangalar yetarli emas'; END IF;
  RETURN new_balance;
END $$;
CREATE FUNCTION add_xp_to_user(p_habit_id uuid, p_xp_amount integer DEFAULT 10) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RETURN '{}'::json; END $$;
CREATE FUNCTION claim_daily_quest(uid uuid, p_quest_id text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN RETURN 0; END $$;
CREATE FUNCTION buy_star(uid uuid) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v timestamptz;
BEGIN
  IF uid IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'own only'; END IF;
  PERFORM spend_coins(uid, 500);
  v := now() + interval '30 days';
  UPDATE profiles SET has_star = true, star_expires_at = v WHERE id = uid;
  RETURN v;
END $$;
CREATE FUNCTION link_telegram_account(p_user_id uuid, p_telegram_chat_id bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN RETURN '{}'::jsonb; END $$;
CREATE FUNCTION send_telegram_request(p_target_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN NULL; END $$;
CREATE FUNCTION respond_telegram_request(p_request_id uuid, p_status text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN NULL; END $$;
CREATE FUNCTION reconcile_daily_missions(p_user_id uuid, p_date date DEFAULT CURRENT_DATE) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RETURN '{}'::json; END $$;

-- Guruh jadvallari RLS — 003/029/031/033 dagidek (hammaga ochiq o'qish)
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY groups_select ON groups FOR SELECT TO authenticated USING (true);
CREATE POLICY groups_insert_own ON groups FOR INSERT TO authenticated WITH CHECK (auth.uid() = admin_id);
CREATE POLICY groups_update_admin ON groups FOR UPDATE TO authenticated USING (auth.uid() = admin_id) WITH CHECK (auth.uid() = admin_id);
CREATE POLICY groups_delete_admin ON groups FOR DELETE TO authenticated USING (auth.uid() = admin_id);
ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_members_select ON group_members FOR SELECT TO authenticated USING (true);
CREATE POLICY group_members_insert_self ON group_members FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY group_members_delete_self_or_admin ON group_members FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM groups g WHERE g.id = group_members.group_id AND g.admin_id = auth.uid()));
ALTER TABLE group_habits ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_habits_select ON group_habits FOR SELECT TO authenticated USING (true);
CREATE POLICY group_habits_write_admin ON group_habits FOR ALL TO authenticated
  USING (is_group_admin(group_habits.group_id, auth.uid())) WITH CHECK (is_group_admin(group_habits.group_id, auth.uid()));
ALTER TABLE group_habit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_habit_logs_select ON group_habit_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY group_habit_logs_insert_own ON group_habit_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY group_habit_logs_update_own ON group_habit_logs FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
REVOKE UPDATE ON group_habit_logs FROM authenticated;
GRANT UPDATE (completed, reps, proof_note) ON group_habit_logs TO authenticated;
ALTER TABLE group_habit_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_habit_links_select ON group_habit_links FOR SELECT TO authenticated USING (true);
ALTER TABLE group_subteams ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_subteams_select ON group_subteams FOR SELECT TO authenticated USING (true);
CREATE POLICY group_subteams_write_admin ON group_subteams FOR ALL TO authenticated
  USING (is_group_admin(group_subteams.group_id, auth.uid())) WITH CHECK (is_group_admin(group_subteams.group_id, auth.uid()));
ALTER TABLE group_subteam_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_subteam_members_select ON group_subteam_members FOR SELECT TO authenticated USING (true);
ALTER TABLE member_goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY member_goals_select ON member_goals FOR SELECT TO authenticated USING (true);
ALTER TABLE group_weekly_winners ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_weekly_winners_select ON group_weekly_winners FOR SELECT TO authenticated USING (true);
