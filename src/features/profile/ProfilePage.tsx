import { lazy, Suspense, useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useLang } from "../../store/LangContext";
import { useUser, useProfile } from "../../store/UserContext";
import {
  Settings, Coins, Zap, Trophy, Loader2, Award,
  Crown, ChevronRight, Star, Flame, Target, Sparkles, X, CheckCircle2, ShoppingBag,
  Lock, Check, MessageSquarePlus, Send, ExternalLink, BookOpen, HelpCircle, Activity, Edit3,
  Users, HeartPulse, ListChecks, Clock, ShieldAlert
} from "lucide-react";
import {
  getProfileById, getFollowCounts, isStarActive, cleanupExpiredFrame
} from "../../services/db";
import { useHabitsQuery, useMyRankQuery } from "../../hooks/queries";
import { useBadgeStats } from "../../hooks/useBadges";
import { useDayStreak } from "../../hooks/useDayStreak";
import { useQuery } from "@tanstack/react-query";
import { MONTHS_FULL } from "../../utils/i18n";
import { FollowListModal, type FollowListKind } from "./components/FollowListModal";
import { CharacterSprite } from "../../components/character/CharacterSprite";
import { useCharacterAvatar } from "../../hooks/useCharacterAvatar";
import { useIsSiteAdmin } from "../../hooks/useIsSiteAdmin";
import { FeedbackModal } from "./components/FeedbackModal";
import { GuideModal } from "./components/GuideModal";
import { InviteFriendsCard } from "./components/InviteFriendsCard";
import { BiometricsOnboardingModal } from "../../components/BiometricsOnboardingModal";
import { getLevel } from "../../utils/levels";
import { getUsernameGlowStyle } from "../../utils/cosmetics";
import type { Profile } from "../../services/supabase";
import { UserBadge } from "../../components/UserBadge";
import { School21BadgesModal, getBadgeCardStyle, computeNativeBadges } from "../../components/School21BadgesModal";
import { motion, AnimatePresence } from "framer-motion";
import { levelName } from "../../utils/localizeData";

// 3D personaj (three.js alohida bo'lakda) — Bosh sahifadagi bilan bir xil model
const Avatar3DCanvas = lazy(() => import("../avatar3d/Avatar3DCanvas"));

type Lang = "uz" | "ru" | "en";

interface ProfilePageProps {
  onNavigate: (tab: string) => void;
  onUserClick?: (userId: string) => void;
  onLogout: () => void;
  lang: Lang;
  onLangChange: (l: Lang) => void;
  onProfileUpdate?: (p: Profile) => void;
}

const BADGE_DEFS = [
  { id: "first_step",    titleKey: "ach_badge_first_step_title", descKey: "ach_badge_first_step_desc", icon: Zap,    color: "#FBBF24", check: (_s: number, _str: number, total: number) => total >= 1 },
  { id: "consistency_7", titleKey: "ach_badge_consistency7_title", descKey: "ach_badge_consistency7_desc", icon: Flame,  color: "#F97316", check: (_s: number, str: number) => str >= 7 },
  { id: "consistency_30",titleKey: "ach_badge_consistency30_title", descKey: "ach_badge_consistency30_desc", icon: Flame,  color: "#EF4444", check: (_s: number, str: number) => str >= 30 },
  { id: "score_100",     titleKey: "ach_badge_score100_title", descKey: "ach_badge_score100_desc", icon: Star,   color: "#3B82F6", check: (s: number) => s >= 100 },
  { id: "score_500",     titleKey: "ach_badge_score500_title", descKey: "ach_badge_score500_desc", icon: Crown,  color: "#8B5CF6", check: (s: number) => s >= 500 },
  { id: "habit_100",     titleKey: "ach_badge_habit100_title", descKey: "ach_badge_habit100_desc", icon: Target, color: "#EC4899", check: (_s: number, _str: number, total: number) => total >= 100 },
] as const;

export function ProfilePage({ onNavigate, onUserClick, lang, onProfileUpdate }: ProfilePageProps) {
  const { t } = useLang();
    const profile = useProfile();
  const isAdmin = useIsSiteAdmin();

  // ─── Yagona kesh (React Query) ──────────────────────────────────────
  const habitsQ = useHabitsQuery(profile.id);
  const rankQ = useMyRankQuery(profile.id, 'monthly');
  const habits: any[] = habitsQ.data || [];
  const rank = rankQ.data || 0;
  const [freshScore, setFreshScore] = useState<number | null>(null);
  const [freshCoins, setFreshCoins] = useState(profile.coins || 0);
  const { updateCoins } = useUser();
  const [starExpiresAt, setStarExpiresAt] = useState<string | null>(profile.star_expires_at ?? null);
  const [showAllBadgesModal, setShowAllBadgesModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [followList, setFollowList] = useState<FollowListKind | null>(null);
  const dayStreak = useDayStreak(profile.id);
  const followQ = useQuery({
    queryKey: ["followCounts", profile.id],
    queryFn: () => getFollowCounts(profile.id),
    staleTime: 60_000,
  });
  const follow = followQ.data ?? { followers: 0, following: 0 };
  // Sozlamalardagi "Shaxsiy parametrlarni tahrirlash" -> /profile?edit=params
  const [searchParams] = useSearchParams();
  const [showBiometricsModal, setShowBiometricsModal] = useState(() => searchParams.get("edit") === "params");
  // Kesh bo'lsa darhol ko'rsatamiz; birinchi marta — asosiy ma'lumot kelguncha.
  const loading = habitsQ.isPending;

  useEffect(() => {
    Promise.all([
      getProfileById(profile.id),
      cleanupExpiredFrame(profile.id),
    ]).then(([freshProfile, effectiveFrame]) => {
      if (freshProfile) {
        setFreshScore(freshProfile.score ?? 0);
        setFreshCoins(freshProfile.coins ?? 0);
        // Sarlavhadagi balans ham serverdagisi bilan bir xil bo'lsin
        if ((freshProfile.coins ?? 0) !== (profile.coins ?? 0)) updateCoins(freshProfile.coins ?? 0);
        setStarExpiresAt(freshProfile.star_expires_at ?? null);
        if (effectiveFrame !== (profile.active_frame ?? null)) {
          onProfileUpdate?.({ ...freshProfile, active_frame: effectiveFrame });
        }
      }
    }).catch(() => {});
  }, [profile.id]);

  // Kontekstdagi o'zgarish (nishon mukofoti, xarid) shu sahifada ham darhol ko'rinsin.
  useEffect(() => {
    if (profile.coins != null) setFreshCoins(profile.coins);
  }, [profile.coins]);
  useEffect(() => {
    if (profile.score != null) setFreshScore(profile.score);
  }, [profile.score]);

  const score = freshScore !== null ? freshScore : (profile.score || 0);
  const lv = getLevel(score);
  // Nishonlar — yagona manba (barcha davr loglari, server sharti bilan bir xil)
  const { stats: statsForBadges, unlockedCount: unlockedTieredCount, rewards: badgeRewards } = useBadgeStats(profile.id, score);
  const tieredBadges = useMemo(() => computeNativeBadges(statsForBadges, undefined, t), [statsForBadges, t]);

  const memberSince = useMemo(() => {
    const d = new Date(profile.created_at);
    if (isNaN(d.getTime())) return "";
    return `${MONTHS_FULL[lang][d.getMonth()]} ${d.getFullYear()}`;
  }, [profile.created_at, lang]);
  const activeHabits = habits.filter((h: any) => h.is_active !== false).length;
  const displayName = profile.display_name || profile.full_name || t("profile_user_fallback");

  // Shohsupadagi personaj: jins + BMI rasmi (vazn o'zgarsa darhol almashadi)
  const look = useCharacterAvatar({ profile });
  // WebGL ishlamasa yoki GPU xotirasi yetmasa — jins + BMI rasmi
  const [avatar3d, setAvatar3d] = useState(true);
  const [waveKey, setWaveKey] = useState(0);

  const heightCm = profile.height_cm || 175;
  const weightKg = profile.weight_kg || 70;
  const heightM = heightCm / 100;
  const bmi = (weightKg / (heightM * heightM)).toFixed(1);
  const showcaseSprite = (
    <>
      <div className="absolute left-1/2 -translate-x-1/2 bottom-11 w-44 h-7 rounded-[50%] border border-emerald-500/40 pointer-events-none" style={{ background: "radial-gradient(ellipse at 50% 40%, rgb(var(--brand-light-rgb)/0.35), #0b1220 70%)", boxShadow: "0 0 28px rgb(var(--brand-rgb)/0.25)" }} />
      <div className="absolute left-1/2 -translate-x-1/2 bottom-[3.4rem] h-56 w-40 animate-breathe">
        <CharacterSprite
          src={look.spriteSrc}
          alt={t("char_showcase_alt")}
          imgClassName="object-contain object-bottom"
          fallbackClassName="w-20 h-20"
        />
      </div>
    </>
  );

  const age = useMemo(() => {
    if (!profile.birth_date) return null;
    const birth = new Date(profile.birth_date);
    const now = new Date();
    if (isNaN(birth.getTime())) return null;

    let computedAge = now.getFullYear() - birth.getFullYear();
    const monthDiff = now.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
      computedAge--;
    }
    return computedAge >= 0 && computedAge <= 120 ? computedAge : null;
  }, [profile.birth_date]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={24} className="animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-2xl mx-auto pb-36 font-sans">
      {/* Shaxsiy profil: personaj — profilning "yuzi", ostida ism va asosiy raqamlar */}
      <div className="premium-card p-6 pb-5 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-40 h-40 bg-primary/5 rounded-full -mr-20 -mt-20 blur-3xl pointer-events-none" />

        <div className="flex items-center justify-between mb-3 relative z-10">
          <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{t("profile_section_title")}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate("edit-profile")}
              aria-label={t("settings_edit_profile")}
              className="w-10 h-10 rounded-xl bg-slate-800/80 border border-slate-700/60 text-slate-300 flex items-center justify-center active:scale-95 cursor-pointer"
            >
              <Edit3 size={16} />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("settings")}
              aria-label={t("sec_settings")}
              className="w-10 h-10 rounded-xl bg-slate-800/80 border border-slate-700/60 text-slate-300 flex items-center justify-center active:scale-95 cursor-pointer"
            >
              <Settings size={16} />
            </button>
          </div>
        </div>

        {/* Shohsupa: 3D personaj (Bosh sahifadagi model); ishlamasa — jins va BMI'ga mos rasm */}
        <div className="relative -mx-6 h-72 overflow-hidden" style={{ background: "var(--app-bg)" }}>
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: "radial-gradient(ellipse 55% 60% at 50% 62%, rgb(var(--brand-rgb)/0.22), rgb(var(--brand-rgb)/0.06) 55%, transparent 75%)" }}
          />
          {avatar3d ? (
            <Suspense fallback={showcaseSprite}>
              <button
                type="button"
                onClick={() => setWaveKey((k) => k + 1)}
                aria-label={t("avatar_tap_hint")}
                className="absolute inset-x-0 top-0 bottom-9 block w-full cursor-pointer"
              >
                <Avatar3DCanvas
                  gender={look.gender}
                  bmi={look.bmi}
                  state="idle"
                  actionKey={waveKey}
                  action="wave"
                  onFail={() => setAvatar3d(false)}
                />
              </button>
            </Suspense>
          ) : (
            showcaseSprite
          )}
          <div className="absolute inset-x-0 bottom-3 flex justify-center">
            <span className="px-3 py-1 rounded-full bg-slate-950/80 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 whitespace-nowrap">
              {t("bmi_short")}: <span className="font-mono">{look.bmiFormatted}</span> • {t(look.bmiCategoryKey)}
            </span>
          </div>
        </div>

        {/* Ism, @username, daraja */}
        <div className="relative z-10 mt-4 flex flex-col items-center text-center">
          <h2 className="text-2xl font-black leading-tight flex items-center gap-2 justify-center max-w-full" style={profile?.username_glow ? getUsernameGlowStyle() : {}}>
            <span className="truncate">{displayName}</span>
            <UserBadge active={isStarActive({ has_star: true, star_expires_at: starExpiresAt })} size={20} />
          </h2>
          <p className="text-sm font-semibold text-slate-400 mt-0.5">@{profile?.username || "user"}</p>
          <div className="mt-2.5 flex items-center justify-center gap-2 flex-wrap">
            <button type="button" onClick={() => onNavigate("achievements")} className="min-h-10 px-3 py-1 rounded-full bg-xp/10 border border-xp/25 text-xp text-xs font-bold flex items-center gap-1.5 active:scale-95 cursor-pointer">
              <Zap size={13} className="fill-xp" /> <span>{t("lvl_short")} <span className="font-mono">{lv.level}</span></span> · {levelName(t, lv.level)}
            </button>
            {profile.profile_private && (
              <span className="px-2.5 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-slate-300 text-[11px] font-semibold flex items-center gap-1">
                <Lock size={11} /> {t("profile_private_badge")}
              </span>
            )}
          </div>
          {memberSince && (
            <p className="mt-2 text-[11px] text-slate-500">{t("profile_member_since").replace("{date}", memberSince)}</p>
          )}
        </div>

        {/* Kuzatuvchilar · Kuzatilmoqda · Reyting */}
        <div className="relative z-10 mt-4 grid grid-cols-3 rounded-2xl bg-slate-950/40 border border-slate-800 divide-x divide-slate-800">
          {([
            { key: "followers", value: follow.followers, label: t("profile_followers"), onClick: () => setFollowList("followers") },
            { key: "following", value: follow.following, label: t("profile_following"), onClick: () => setFollowList("following") },
            { key: "rank", value: rank > 0 ? `#${rank}` : "—", label: t("sec_leaderboard"), onClick: () => onNavigate("leaderboard") },
          ]).map((x) => (
            <button key={x.key} type="button" onClick={x.onClick} className="py-3 flex flex-col items-center active:bg-slate-800/40 transition-colors cursor-pointer first:rounded-l-2xl last:rounded-r-2xl">
              <span className="text-lg font-black font-mono text-white leading-none">{x.value}</span>
              <span className="text-[11px] text-slate-400 mt-1">{x.label}</span>
            </button>
          ))}
        </div>

        {/* Keyingi darajagacha */}
        <div className="relative z-10 mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-300">{t("lvl_short")} <span className="font-mono">{lv.level}</span> → <span className="font-mono">{lv.level + 1}</span></span>
            <span className="text-slate-400">{t("profile_level_left").replace("{n}", String(Math.max(0, (lv.next ?? score) - score)))}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" style={{ width: `${lv.progress}%` }} />
          </div>
        </div>
      </div>

      {/* Asosiy ko'rsatkichlar */}
      <div className="-mt-2 grid grid-cols-4 gap-2">
        {([
          { key: "streak", icon: Flame, tone: "text-orange-400", value: dayStreak.current, label: t("profile_stat_streak"), onClick: () => onNavigate("dashboard") },
          { key: "xp", icon: Zap, tone: "text-xp", value: score, label: t("profile_stat_xp"), onClick: () => onNavigate("achievements") },
          { key: "coins", icon: Coins, tone: "text-amber-400", value: freshCoins, label: t("profile_stat_coins"), onClick: () => onNavigate("store") },
          { key: "habits", icon: ListChecks, tone: "text-emerald-400", value: activeHabits, label: t("profile_stat_habits"), onClick: () => onNavigate("habits") },
        ]).map(({ key, icon: Icon, tone, value, label, onClick }) => (
          <button
            key={key}
            type="button"
            onClick={onClick}
            className="flex flex-col items-center gap-1 py-3 rounded-2xl bg-slate-900/50 border border-slate-800/80 active:scale-95 transition-all cursor-pointer"
          >
            <Icon size={17} className={tone} />
            <span className="text-base font-black font-mono text-white leading-none">{value}</span>
            <span className="text-[10px] text-slate-400 leading-tight text-center px-0.5">{label}</span>
          </button>
        ))}
      </div>

      {/* Nishonlar */}
      <button
        type="button"
        onClick={() => setShowAllBadgesModal(true)}
        className="-mt-2 w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-amber-500/[0.07] border border-amber-500/25 text-left active:scale-[0.99] transition-all cursor-pointer"
      >
        <span className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
          <Award size={18} className="text-amber-400" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-white">{t("sec_badges")}</span>
          <span className="block text-[11px] text-slate-400 font-mono">{unlockedTieredCount}/{tieredBadges.length}</span>
        </span>
        {badgeRewards.readyCoins > 0 && (
          <span className="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-black font-mono flex items-center gap-0.5 animate-pulse">
            <Coins size={11} />+{badgeRewards.readyCoins}
          </span>
        )}
        <ChevronRight size={16} className="text-slate-500 shrink-0" />
      </button>

      {/* Barcha bo'limlar: dock'da yo'q hamma sahifalar bitta joyda */}
      <section aria-label={t("sec_all_title")} className="-mt-2 space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 px-1">{t("sec_all_title")}</h3>
        <nav className="grid grid-cols-4 gap-2">
          {([
            { id: "habits", label: t("sec_habits"), icon: ListChecks },
            { id: "habits?section=routines", label: t("sec_routine"), icon: Clock },
            { id: "groups", label: t("sec_groups"), icon: Users },
            { id: "health", label: t("sec_health"), icon: HeartPulse },
            { id: "leaderboard", label: t("sec_leaderboard"), icon: Trophy },
            { id: "store", label: t("sec_store"), icon: ShoppingBag },
            { id: "achievements", label: t("sec_badges"), icon: Award },
            { id: "settings", label: t("sec_settings"), icon: Settings },
          ]).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className="flex flex-col items-center justify-center gap-1.5 py-3.5 rounded-2xl bg-slate-900/50 border border-slate-800/80 backdrop-blur-xl text-slate-300 hover:text-emerald-400 hover:border-emerald-500/30 active:scale-95 transition-all cursor-pointer"
            >
              <Icon size={19} className="text-emerald-400" />
              <span className="text-[10px] font-semibold leading-tight text-center px-0.5">{label}</span>
            </button>
          ))}
        </nav>
        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate("admin")}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 active:scale-[0.99] transition-all cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold">
              <ShieldAlert size={18} /> {t("sec_admin")}
            </span>
            <ChevronRight size={16} />
          </button>
        )}
      </section>

      {/* Do'stlarni taklif qilish (058) */}
      <InviteFriendsCard />

      {/* Anthropometrics / Biometrics Card */}
      <div
        onClick={() => setShowBiometricsModal(true)}
        className="premium-card p-5 cursor-pointer hover:border-emerald-500/30 transition-all active:scale-[0.99] group"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Activity size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-white group-hover:text-emerald-400 transition-colors">
                {t("profile_body_title")}
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">
                {heightCm} {t("unit_cm")} • {weightKg} {t("unit_kg")}{age !== null ? ` • ${t("profile_age").replace("{n}", String(age))}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowBiometricsModal(true);
            }}
            className="min-h-10 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-400 font-bold text-xs border border-emerald-500/20 hover:bg-emerald-500/20 transition-all cursor-pointer flex items-center gap-1 shrink-0"
          >
            <Edit3 size={13} /> {t("profile_edit_btn")}
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2.5 mt-4">
          <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800/80 text-center">
            <span className="text-[10px] uppercase text-slate-400 block mb-0.5">{t("profile_height")}</span>
            <p className="text-sm font-bold font-mono text-emerald-400">{heightCm} {t("unit_cm")}</p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800/80 text-center">
            <span className="text-[10px] uppercase text-slate-400 block mb-0.5">{t("profile_weight")}</span>
            <p className="text-sm font-bold font-mono text-emerald-400">{weightKg} {t("unit_kg")}</p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800/80 text-center">
            <span className="text-[10px] uppercase text-slate-400 block mb-0.5">
              BMI
            </span>
            <p className="text-sm font-bold font-mono text-emerald-400">{bmi}</p>
          </div>
        </div>
      </div>

      {/* Help & Support Section */}
      <div className="premium-card p-5">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <HelpCircle size={18} />
          </div>
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-white">{t("help_title")}</h3>
            <p className="text-[11px] text-slate-400 font-medium">{t("help_sub")}</p>
          </div>
        </div>

        <div className="space-y-3">
          {/* Row 1: Feedback */}
          <motion.div
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowFeedbackModal(true)}
            className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 hover:border-slate-700/80 transition-all flex items-center justify-between gap-3 cursor-pointer group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                <MessageSquarePlus size={20} />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors truncate">
                  {t("help_feedback")}
                </h4>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {t("help_feedback_sub")}
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="text-slate-500 group-hover:text-emerald-400 transition-colors shrink-0" />
          </motion.div>

          {/* Row 2: Support */}
          <motion.div
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => window.open('https://t.me/tracker_support_bot', '_blank')}
            className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 hover:border-slate-700/80 transition-all flex items-center justify-between gap-3 cursor-pointer group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 shrink-0">
                <Send size={20} />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-white group-hover:text-cyan-400 transition-colors truncate">
                  {t("help_contact")}
                </h4>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {t("help_contact_sub")}
                </p>
              </div>
            </div>
            <ExternalLink size={16} className="text-slate-500 group-hover:text-cyan-400 transition-colors shrink-0" />
          </motion.div>

          {/* Row 3: Guide */}
          <motion.div
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowGuideModal(true)}
            className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 hover:border-slate-700/80 transition-all flex items-center justify-between gap-3 cursor-pointer group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
                <BookOpen size={20} />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-white group-hover:text-purple-400 transition-colors truncate">
                  {t("help_guide")}
                </h4>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {t("help_guide_sub")}
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="text-slate-500 group-hover:text-purple-400 transition-colors shrink-0" />
          </motion.div>
        </div>
      </div>

      {followList && (
        <FollowListModal
          userId={profile.id}
          kind={followList}
          onKindChange={setFollowList}
          counts={follow}
          onClose={() => setFollowList(null)}
          onUserClick={onUserClick}
        />
      )}

      {/* Biometrics Onboarding / Edit Modal */}
      {showBiometricsModal && (
        <BiometricsOnboardingModal
          isOpen={showBiometricsModal}
          onClose={() => setShowBiometricsModal(false)}
          profile={profile}
          onProfileUpdate={onProfileUpdate}
          allowDismiss={true}
        />
      )}

      {/* School 21 Tiered Badges Modal */}
      <School21BadgesModal
        isOpen={showAllBadgesModal}
        onClose={() => setShowAllBadgesModal(false)}
        profile={profile}
        stats={statsForBadges}
      />

      {/* Feedback Modal */}
      {showFeedbackModal && (
        <FeedbackModal
          isOpen={showFeedbackModal}
          onClose={() => setShowFeedbackModal(false)}
          profile={profile}
        />
      )}

      {/* Guide & FAQ Modal */}
      {showGuideModal && (
        <GuideModal
          isOpen={showGuideModal}
          onClose={() => setShowGuideModal(false)}
        />
      )}
    </div>
  );
}
