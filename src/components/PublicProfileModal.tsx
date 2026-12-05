// Boshqa foydalanuvchi profili (pastdan chiqadigan oyna).
//
// Tuzilishi: daraja halqasi bilan avatar → XP va keyingi darajagacha qolgani →
// siz bilan solishtirish → 4 ta ko'rsatkich → nishonlar → pastda yopishgan
// amallar (Kuzatish + Telegram/Instagram). Faqat yig'ma raqamlar: odatlar va
// kunlik belgilar hech qachon ko'rsatilmaydi (055: get_public_profile_stats).
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  X, Flame, Loader2, Check, Lock, Send, UserPlus, UserCheck, Crown, Instagram,
  AlertTriangle, Trophy, CheckCircle2, CalendarCheck, Sparkles, TrendingUp, TrendingDown, Equal,
} from "lucide-react";
import { HabitIcon } from "./HabitIcon";
import {
  getPublicProfileStats,
  followUser, unfollowUser, checkFollowing, getFollowCounts,
  getTelegramRequestStatus, sendTelegramRequest, isStarActive,
} from "../services/db";
import { getLevel } from "../utils/levels";
import { getUsernameGlowStyle } from "../utils/cosmetics";
import type { Profile } from "../services/supabase";
import { useLang } from "../store/LangContext";
import { UserBadge } from "./UserBadge";
import { AvatarFrame } from "./AvatarFrame";
import { useScrollLock } from "../hooks/useScrollLock";
import { publicName, nameInitials } from "../utils/publicName";
import { computeNativeBadges } from "./School21BadgesModal";
import type { PublicProfileStats } from "../services/db";

interface PublicProfileModalProps {
  viewingId: string;
  myProfile: Profile;
  onClose: () => void;
}

const LEVEL_LABELS = ["", "level_1", "level_2", "level_3", "level_4", "level_5", "level_6", "level_7", "level_8", "level_9", "level_10"] as const;

/** Avatar atrofidagi daraja halqasi — keyingi darajaga qancha qolganini ko'rsatadi */
function LevelRing({ progress, color, children }: { progress: number; color: string; children: React.ReactNode }) {
  const size = 112;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.max(0.02, progress / 100)) }}
          transition={{ duration: 0.9, ease: "easeOut", delay: 0.15 }}
        />
      </svg>
      <div className="absolute inset-[10px] flex items-center justify-center">{children}</div>
    </div>
  );
}

export function PublicProfileModal({ viewingId, myProfile, onClose }: PublicProfileModalProps) {
  const { t } = useLang();
  useScrollLock(true);
  const [data, setData] = useState<PublicProfileStats | null>(null);
  const [followCounts, setFollowCounts] = useState({ followers: 0, following: 0 });
  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [tgStatus, setTgStatus] = useState<'none' | 'pending' | 'approved' | 'cooldown'>('none');
  const [tgRetryAt, setTgRetryAt] = useState<string | null>(null);
  const [tgLoading, setTgLoading] = useState(false);

  const isSelf = viewingId === myProfile.id;

  useEffect(() => {
    async function load() {
      setLoading(true);
      setLoadError(false);
      try {
        const [stats, fc, following] = await Promise.all([
          getPublicProfileStats(viewingId),
          getFollowCounts(viewingId),
          !isSelf ? checkFollowing(myProfile.id, viewingId) : Promise.resolve(false),
        ]);
        const s = stats as any;
        setData(s);
        setFollowCounts(fc);
        setIsFollowing(following as boolean);
        if (!isSelf && s?.profile?.telegram_private && s?.profile?.has_telegram) {
          const { status, retryAt } = await getTelegramRequestStatus(myProfile.id, viewingId);
          setTgStatus(status);
          setTgRetryAt(retryAt || null);
        }
      } catch {
        setLoadError(true);
      }
      setLoading(false);
    }
    load();
  }, [viewingId]);

  async function handleFollow() {
    if (!data || followBusy) return;
    const wasFollowing = isFollowing;
    setFollowBusy(true);
    setIsFollowing(!wasFollowing);
    setFollowCounts((prev) => ({ ...prev, followers: prev.followers + (wasFollowing ? -1 : 1) }));
    try {
      if (wasFollowing) await unfollowUser(myProfile.id, viewingId);
      else await followUser(myProfile.id, viewingId, myProfile.display_name);
    } catch {
      setIsFollowing(wasFollowing);
      setFollowCounts((prev) => ({ ...prev, followers: prev.followers + (wasFollowing ? 1 : -1) }));
      toast.error(t('pp_follow_error'));
    } finally {
      setFollowBusy(false);
    }
  }

  function formatCooldown(retryAt: string | null): string {
    const ms = retryAt ? new Date(retryAt).getTime() - Date.now() : 0;
    if (ms <= 0) return t('pp_request_cooldown_m').replace('{m}', '0');
    const totalMins = Math.ceil(ms / 60000);
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return h > 0
      ? t('pp_request_cooldown_hm').replace('{h}', String(h)).replace('{m}', String(m))
      : t('pp_request_cooldown_m').replace('{m}', String(m));
  }

  async function handleTelegram() {
    if (tgLoading) return;
    if (tgStatus === 'pending') { toast(t('pp_request_sent')); return; }
    if (tgStatus === 'cooldown') { toast(formatCooldown(tgRetryAt)); return; }
    setTgLoading(true);
    try {
      await sendTelegramRequest(viewingId);
      setTgStatus('pending');
      setTgRetryAt(null);
      toast.success(t('pp_request_sent'));
    } catch (e: any) {
      if (e?.message === 'COOLDOWN') {
        const { status, retryAt } = await getTelegramRequestStatus(myProfile.id, viewingId);
        setTgStatus(status);
        setTgRetryAt(retryAt || null);
        toast(formatCooldown(retryAt || null));
      } else {
        toast.error(t('err_loading'));
      }
    }
    setTgLoading(false);
  }

  // Escape / Android "Orqaga" — oynani yopadi (hook har renderda chaqiriladi)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (loading || !data) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md"
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {loading ? (
          <Loader2 size={28} className="animate-spin text-primary" />
        ) : (
          <div className="mx-6 flex flex-col items-center gap-4 p-6 rounded-3xl bg-slate-900 border border-white/10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 flex items-center justify-center">
              <AlertTriangle size={22} className="text-rose-400" />
            </div>
            <p className="text-sm text-slate-300">{t('err_loading')}</p>
            <button type="button" onClick={onClose} data-modal-close-trigger
              className="h-11 px-6 rounded-2xl bg-white/5 text-sm font-semibold text-slate-200">
              {t('close')}
            </button>
          </div>
        )}
      </div>
    );
  }

  const { profile, isPrivate, totalCompleted, activeDays, bestStreak, currentStreak } = data;
  const lv = getLevel(profile.score || 0);
  const score = profile.score || 0;
  const name = publicName(profile, t('pp_user'));
  const initials = nameInitials(name);
  const earnedBadges = isPrivate ? [] : computeNativeBadges({ score, totalCompleted, activeDays, bestStreak }).filter((b) => b.isUnlocked);
  const xpLeft = lv.next != null ? Math.max(0, lv.next - score) : 0;
  const diff = (myProfile.score || 0) - score;

  const tgVisible = !isSelf && !!(profile.telegram_username || profile.has_telegram);
  const tgOpen = !!profile.telegram_username && (!profile.telegram_private || tgStatus === 'approved');

  const stats = [
    { icon: Flame, label: t('pp_current_streak'), value: currentStreak, tone: "bg-orange-500/15 text-orange-400" },
    { icon: Trophy, label: t('pp_best_streak'), value: bestStreak, tone: "bg-amber-500/15 text-amber-400" },
    { icon: CheckCircle2, label: t('pp_total_done'), value: totalCompleted, tone: "bg-emerald-500/15 text-emerald-400" },
    { icon: CalendarCheck, label: t('pp_active_days'), value: activeDays, tone: "bg-sky-500/15 text-sky-400" },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={name}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md overscroll-contain"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
        className="w-full sm:max-w-md max-h-[90dvh] flex flex-col rounded-t-[2rem] sm:rounded-[2rem] bg-slate-900 border border-white/10 text-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {/* Hero — daraja rangidagi yog'du */}
          <div className="relative px-5 pt-3 pb-5 text-center">
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-56 pointer-events-none"
              style={{ background: `radial-gradient(120% 90% at 50% 0%, ${lv.color}2e 0%, transparent 65%)` }} />
            <div className="relative mx-auto mb-1 h-1.5 w-10 rounded-full bg-white/15 sm:hidden" aria-hidden="true" />
            <button type="button" onClick={onClose} data-modal-close-trigger aria-label={t('close')}
              className="absolute top-3 right-3 w-10 h-10 rounded-2xl flex items-center justify-center bg-white/5 text-slate-400 hover:text-white transition-colors">
              <X size={18} />
            </button>

            <div className="relative mt-4 flex justify-center">
              <LevelRing progress={lv.progress} color={lv.color}>
                <AvatarFrame frameId={profile.active_frame}>
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt="" className="w-[92px] h-[92px] rounded-full object-cover" />
                  ) : (
                    <div className="w-[92px] h-[92px] rounded-full flex items-center justify-center text-3xl font-bold"
                      style={{ background: profile.avatar_color || lv.color, color: "#0E1117" }}>
                      {initials}
                    </div>
                  )}
                </AvatarFrame>
              </LevelRing>
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 min-w-8 h-8 px-2 rounded-full flex items-center justify-center font-mono text-sm font-bold text-black border-[3px] border-slate-900"
                style={{ background: lv.color }}>
                {lv.level}
              </span>
            </div>

            <div className="relative mt-4 flex items-center justify-center gap-1.5 min-w-0">
              <h2 className="text-xl font-bold leading-tight truncate" style={profile.username_glow ? getUsernameGlowStyle() : undefined}>
                {name}
              </h2>
              <UserBadge active={isStarActive(profile)} size={15} />
              {profile.is_admin && <Crown size={15} className="text-amber-400 shrink-0" />}
            </div>
            {profile.username && <p className="relative text-sm text-slate-400 mt-0.5">@{profile.username}</p>}

            {/* Daraja va XP — yulduz emas: bu tajriba ballari */}
            <div className="relative mt-4 mx-auto max-w-xs">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: lv.color }}>
                  <HabitIcon emoji={lv.icon} size={13} noWrapper />
                  {t('levelup_level').replace('{n}', String(lv.level))} · {t(LEVEL_LABELS[Math.min(lv.level, 10)] as any)}
                </span>
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Sparkles size={12} className="text-amber-400" />
                  <span className="font-mono font-semibold">{score}</span> XP
                </span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <motion.div className="h-full rounded-full" style={{ background: lv.color }}
                  initial={{ width: 0 }} animate={{ width: `${lv.progress}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 text-right">
                {t('pp_xp_to_next').replace('{n}', String(xpLeft))}
              </p>
            </div>

            {profile.bio && (
              <p className="relative mt-3 text-sm leading-relaxed text-slate-300 line-clamp-3 break-words">{profile.bio}</p>
            )}

            <div className="relative mt-3 flex items-center justify-center gap-4 text-sm">
              <span className="text-slate-400"><span className="font-mono font-semibold text-white">{followCounts.followers}</span> {t('profile_followers')}</span>
              <span className="w-1 h-1 rounded-full bg-slate-600" aria-hidden="true" />
              <span className="text-slate-400"><span className="font-mono font-semibold text-white">{followCounts.following}</span> {t('profile_following')}</span>
            </div>
          </div>

          {/* Siz bilan solishtirish — kichik raqobat ruhi */}
          {!isSelf && (
            <div className="mx-5 mb-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
              <span className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center ${
                diff > 0 ? "bg-emerald-500/15 text-emerald-400" : diff < 0 ? "bg-amber-500/15 text-amber-400" : "bg-white/5 text-slate-300"
              }`}>
                {diff > 0 ? <TrendingUp size={17} /> : diff < 0 ? <TrendingDown size={17} /> : <Equal size={17} />}
              </span>
              <p className="text-sm text-slate-300 leading-snug">
                {diff > 0
                  ? t('pp_cmp_you_ahead').replace('{n}', String(diff))
                  : diff < 0
                    ? t('pp_cmp_they_ahead').replace('{name}', name).replace('{n}', String(-diff))
                    : t('pp_cmp_equal')}
              </p>
            </div>
          )}

          {/* Ko'rsatkichlar */}
          {isPrivate ? (
            <div className="mx-5 mb-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-sm text-slate-400">
              <span className="shrink-0 w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center"><Lock size={16} /></span>
              {t('pp_private_stats')}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 px-5 mb-4">
              {stats.map((st, i) => (
                <motion.div key={st.label}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 min-w-0">
                  <span className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${st.tone}`}>
                    <st.icon size={18} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-mono text-lg font-bold leading-none">{st.value}</span>
                    <span className="block mt-1 text-[11px] text-slate-400 leading-tight truncate">{st.label}</span>
                  </span>
                </motion.div>
              ))}
            </div>
          )}

          {/* Nishonlar — gorizontal lenta */}
          {earnedBadges.length > 0 && (
            <div className="mb-4">
              <p className="px-5 mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t('pp_badges_earned')} <span className="font-mono">{earnedBadges.length}</span>
              </p>
              <div className="flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                {earnedBadges.map((b) => (
                  <div key={b.id} className="shrink-0 w-[76px] flex flex-col items-center gap-1.5 text-center">
                    <span className="w-14 h-14 rounded-2xl flex items-center justify-center"
                      style={{ background: `${b.color}1f`, color: b.color, boxShadow: `inset 0 0 0 1px ${b.color}40` }}>
                      <b.icon size={24} />
                    </span>
                    <span className="text-[11px] leading-tight text-slate-300 line-clamp-2">{b.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isSelf && (
            <p className="px-5 pb-5 text-xs text-center text-slate-500">{t('pp_self_view_hint')}</p>
          )}
        </div>

        {/* Amallar — doim ko'rinib turadi */}
        {!isSelf && (
          <div className="shrink-0 flex items-center gap-2 border-t border-white/10 bg-slate-900/95 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <button type="button" onClick={handleFollow} disabled={followBusy}
              className={`flex-1 h-12 rounded-2xl flex items-center justify-center gap-2 text-sm font-semibold transition-all active:scale-[0.98] ${
                isFollowing ? "bg-white/5 border border-white/10 text-slate-300" : "bg-primary text-black"
              }`}>
              {isFollowing ? <UserCheck size={17} /> : <UserPlus size={17} />}
              {isFollowing ? t('following') : t('follow')}
            </button>

            {tgVisible && (tgOpen ? (
              <a href={`https://t.me/${profile.telegram_username}`} target="_blank" rel="noreferrer"
                aria-label={t('profile_open_tg')}
                className="shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center bg-sky-500/15 text-sky-400 border border-sky-400/25">
                <Send size={18} />
              </a>
            ) : (
              <button type="button" onClick={handleTelegram} disabled={tgLoading}
                aria-label={tgStatus === 'pending' ? t('pp_request_sent') : tgStatus === 'cooldown' ? formatCooldown(tgRetryAt) : t('pp_request_btn')}
                className={`shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center border ${
                  tgStatus === 'pending' ? "bg-emerald-500/10 text-emerald-400 border-emerald-400/25"
                    : tgStatus === 'cooldown' ? "bg-white/5 text-slate-500 border-white/10"
                      : "bg-sky-500/15 text-sky-400 border-sky-400/25"
                }`}>
                {tgLoading ? <Loader2 size={18} className="animate-spin" />
                  : tgStatus === 'pending' ? <Check size={18} />
                    : tgStatus === 'cooldown' ? <Lock size={17} /> : <Send size={18} />}
              </button>
            ))}

            {profile.instagram_username && (
              <a href={`https://instagram.com/${profile.instagram_username}`} target="_blank" rel="noreferrer"
                aria-label={t('profile_open_ig')}
                className="shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center bg-pink-500/15 text-pink-400 border border-pink-400/25">
                <Instagram size={18} />
              </a>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}
