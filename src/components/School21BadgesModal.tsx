import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Zap, Flame, Crown, Award, Footprints, CalendarCheck, Star,
  Lock, X, Check, Gift, Sparkles, Target
} from "lucide-react";
import type { Profile } from "../services/supabase";
import { useUser } from "../store/UserContext";
import { useLang } from "../store/LangContext";
import { useScrollLock } from "../hooks/useScrollLock";
import { useBadgeClaimsQuery } from "../hooks/queries";
import { useClaimBadgeRewards } from "../hooks/useBadges";
import { BadgeRewardPill, BadgeRewardsBanner } from "./BadgeReward";

import {
  evaluateBadges, summarizeBadgeRewards, badgeRewardState,
  type BadgeTier, type BadgeStats, type EvaluatedBadge,
} from "../utils/badges";
import { localizeBadge } from "../utils/localizeData";

export type { BadgeTier };

const BADGE_ICONS: Record<string, React.ElementType> = {
  first_step: Zap,
  morning_hero: Footprints,
  health_ambassador: CalendarCheck,
  consistency_7: Flame,
  knowledge_miner: Star,
  consistency_30: Crown,
  consistency_100: Award,
};

export interface NativeBadge extends EvaluatedBadge {
  icon: React.ElementType;
}

export type TieredBadge = NativeBadge;

/** Nishon statistikasi — useBadgeStats() dan (barcha davr, server bilan bir xil). */
export type UserStatsForBadges = BadgeStats;

export function computeNativeBadges(stats: UserStatsForBadges, claimedBadgeIds: ReadonlySet<string> = new Set(), t?: (key: any, fallback?: string) => string): NativeBadge[] {
  return evaluateBadges(stats, claimedBadgeIds).map((b) => ({ ...(t ? localizeBadge(t, b) : b), icon: BADGE_ICONS[b.id] || Award }));
}

export const computeTieredBadges = computeNativeBadges;

export interface School21BadgesModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile?: Profile;
  stats: UserStatsForBadges;
}

export type BadgesModalProps = School21BadgesModalProps;

// Helper function for Tier styling
export function getBadgeCardStyle(tier: BadgeTier, isUnlocked: boolean) {
  if (!isUnlocked) {
    return "bg-slate-900/60 border-slate-800/80 text-slate-500 opacity-70";
  }

  switch (tier) {
    case "bronze":
      return "bg-amber-950/30 border-amber-600/40 text-amber-500 shadow-md shadow-amber-950/20 hover:border-amber-500";
    case "silver":
      return "bg-slate-800/80 border-slate-400/40 text-slate-300 shadow-md shadow-slate-900/30 hover:border-slate-300";
    case "gold":
      return "bg-yellow-500/15 border-yellow-400/50 text-yellow-400 shadow-lg shadow-yellow-500/20 hover:border-yellow-300";
    case "diamond":
      return "bg-cyan-500/15 border-cyan-400/50 text-cyan-300 shadow-lg shadow-cyan-500/25 hover:border-cyan-300 animate-pulse";
    case "emerald":
      return "bg-emerald-500/15 border-emerald-400/50 text-emerald-400 shadow-lg shadow-emerald-500/20 hover:border-emerald-300";
    case "special":
      return "bg-rose-500/15 border-rose-400/50 text-rose-300 shadow-lg shadow-rose-500/20 hover:border-rose-300";
    case "sapphire":
      return "bg-blue-500/15 border-blue-400/50 text-blue-300 shadow-lg shadow-blue-500/20 hover:border-blue-300";
    default:
      return "bg-slate-800 border-slate-700 text-slate-200";
  }
}

export function School21BadgesModal({ isOpen, onClose, profile: propsProfile, stats }: School21BadgesModalProps) {
  useScrollLock(isOpen);
  const { profile: contextProfile } = useUser();
  const profile = contextProfile || propsProfile;
  const { t } = useLang();

  const [selectedBadge, setSelectedBadge] = useState<NativeBadge | null>(null);
  // Olingan nishonlar serverdagi badge_claims jadvalidan (umumiy kesh).
  const claimsQ = useBadgeClaimsQuery(profile?.id);
  const { claim, claiming } = useClaimBadgeRewards(profile?.id);

  if (!isOpen) return null;

  const claimedIds = claimsQ.data ?? new Set<string>();
  const badges = computeNativeBadges(stats, claimedIds, t);
  const totalUnlocked = badges.filter((b) => b.isUnlocked).length;
  const summary = summarizeBadgeRewards(badges);
  const rewards = claimsQ.isSuccess ? summary : { ...summary, readyIds: [], readyCoins: 0, readyXp: 0 };
  // Olingan holat yuklanmaguncha "Olish" tugmalari ko'rsatilmaydi.
  const rewardState = (b: NativeBadge) => {
    const s = badgeRewardState(b);
    return s === "ready" && !claimsQ.isSuccess ? "locked" : s;
  };

  async function handleClaimReward(badge: NativeBadge) {
    if (!badge.isUnlocked || claimedIds.has(badge.id)) return;
    // Shartlar va mukofot miqdori serverda tekshiriladi (claim_badge_reward).
    const ok = await claim([badge.id], badge.id);
    if (ok) setSelectedBadge(null);
  }

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overscroll-contain touch-none"
      >
        <motion.div
          initial={{ scale: 0.92, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 20 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl rounded-3xl bg-slate-950 border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh] overscroll-contain touch-pan-y"
        >
          {/* Modal Header */}
          <div className="p-6 border-b border-slate-800 bg-slate-900/80 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-sm">
                <Award size={22} />
              </div>
              <div>
                <h2 className="text-lg font-black tracking-tight text-white">
                  {t("prf_badges_all_title")}
                </h2>
                <p className="text-xs text-slate-400 font-medium">
                  {t("prf_badges_all_sub").replace("{n}", String(totalUnlocked)).replace("{total}", String(badges.length))}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              data-modal-close-trigger
              aria-label={t("close")}
              className="p-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all"
            >
              <X size={18} />
            </button>
          </div>

          {/* Badges Body - Modern Vertical Stack List */}
          <div className="p-6 overflow-y-auto flex-1 space-y-3">
            <BadgeRewardsBanner
              rewards={rewards}
              busy={claiming === "all"}
              onClaimAll={() => void claim(rewards.readyIds, "all")}
            />
            {badges.map((badge) => {
              const Icon = badge.icon;
              const cardStyle = getBadgeCardStyle(badge.tier, badge.isUnlocked);

              return (
                <motion.div
                  key={badge.id}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setSelectedBadge(badge)}
                  className={`p-4 rounded-2xl border flex items-center justify-between gap-3.5 cursor-pointer transition-all ${cardStyle}`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {/* Left Badge Icon */}
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md relative"
                      style={{
                        background: badge.isUnlocked ? `${badge.color}25` : "rgba(255,255,255,0.05)",
                        border: `2px solid ${badge.isUnlocked ? badge.color : "rgba(255,255,255,0.1)"}`,
                        boxShadow: badge.isUnlocked ? `0 0 16px ${badge.color}35` : "none",
                      }}
                    >
                      {badge.isUnlocked ? (
                        <Icon size={24} style={{ color: badge.color }} />
                      ) : (
                        <Lock size={18} className="text-slate-500" />
                      )}
                    </div>

                    {/* Center Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-900/80 border border-white/10 text-amber-400">
                          {badge.tierLabel}
                        </span>
                        {badge.isUnlocked ? (
                          <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                            <Check size={11} /> {t("done")}
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono font-bold text-slate-400">
                            {badge.progress.current}/{badge.progress.target}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-white truncate">{badge.title}</h3>
                      <p className="text-xs text-slate-400 leading-snug mt-0.5">
                        {badge.isUnlocked ? badge.description : badge.howToEarn}
                      </p>

                      <div className="mt-2 flex items-center gap-2">
                        <BadgeRewardPill
                          coins={badge.reward.coins}
                          state={rewardState(badge)}
                          busy={claiming === badge.id || claiming === "all"}
                          onClaim={() => void handleClaimReward(badge)}
                        />
                        <span className="text-[10px] font-mono font-bold text-slate-500">+{badge.reward.xp} XP</span>
                      </div>

                      {/* In-Card Progress Bar for Locked Badges */}
                      {!badge.isUnlocked && (
                        <div className="mt-3 pt-2 border-t border-white/5">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[9px] text-slate-500 font-medium">{t("prf_badge_progress")}</span>
                            <span className="text-[10px] text-slate-400 font-mono font-bold">
                              {badge.progress.current}/{badge.progress.target}
                            </span>
                          </div>
                          <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden border border-slate-700/50">
                            <div
                              className="bg-emerald-500 h-full rounded-full transition-all"
                              style={{ width: `${Math.min(100, Math.round((badge.progress.current / badge.progress.target) * 100))}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Modal Footer */}
          <div className="p-4 border-t border-slate-800 bg-slate-900 flex justify-end shrink-0">
            <button
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black active:scale-95 transition-all shadow-md"
            >
              {t("close")}
            </button>
          </div>
        </motion.div>
      </div>

      {/* Interactive Badge Detail Inspection Modal */}
      <AnimatePresence>
        {selectedBadge && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 15 }}
              className="w-full max-w-sm rounded-3xl bg-slate-950 border border-slate-800 p-6 shadow-2xl relative overflow-hidden text-center"
            >
              <button
                onClick={() => setSelectedBadge(null)}
                className="absolute top-4 right-4 p-2 rounded-2xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>

              {/* Animated Particle Glow Effect */}
              <div
                className="absolute -top-12 left-1/2 -translate-x-1/2 w-44 h-44 rounded-full blur-3xl pointer-events-none opacity-40 animate-pulse"
                style={{ background: selectedBadge.color }}
              />

              <div className="flex flex-col items-center text-center mt-2 relative z-10">
                {/* Large Icon Circle */}
                <div
                  className="w-20 h-20 rounded-3xl flex items-center justify-center mb-3 shadow-2xl relative"
                  style={{
                    background: selectedBadge.isUnlocked ? `${selectedBadge.color}25` : "rgba(255,255,255,0.05)",
                    border: `3px solid ${selectedBadge.isUnlocked ? selectedBadge.color : "rgba(255,255,255,0.15)"}`,
                    boxShadow: selectedBadge.isUnlocked ? `0 0 35px ${selectedBadge.color}60` : "none",
                  }}
                >
                  {selectedBadge.isUnlocked ? (
                    <selectedBadge.icon size={38} style={{ color: selectedBadge.color }} />
                  ) : (
                    <Lock size={30} className="text-slate-500" />
                  )}
                </div>

                <span className="text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-slate-900 border border-slate-700 text-amber-400 mb-2">
                  {selectedBadge.tierLabel}
                </span>

                <h3 className="text-lg font-black text-white mb-2">{selectedBadge.title}</h3>

                {/* Description */}
                <p className="text-xs text-slate-300 leading-relaxed mb-5 px-2">
                  {selectedBadge.description}
                </p>

                {/* Progress Bar Track */}
                <div className="w-full text-left p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2 mb-5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <Target size={14} className="text-emerald-400" /> {t("prf_badge_condition")}
                    </span>
                    <span className="text-emerald-400 font-mono">
                      {selectedBadge.progress.current} / {selectedBadge.progress.target}
                    </span>
                  </div>

                  <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden border border-slate-700/60">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${Math.min(
                          100,
                          Math.round((selectedBadge.progress.current / selectedBadge.progress.target) * 100)
                        )}%`,
                      }}
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
                      transition={{ duration: 0.8 }}
                    />
                  </div>

                  <p className="text-[11px] text-slate-400 leading-snug">
                    {selectedBadge.howToEarn}
                  </p>
                </div>

                {/* Reward Section */}
                <div className="w-full p-3 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-emerald-500/10 border border-amber-500/20 mb-5 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Gift className="w-4 h-4 text-amber-400" /> {t("badge_reward_label")}
                  </span>
                  <span className="text-xs font-black text-amber-400 font-mono">
                    +{selectedBadge.reward.coins} {t("store_coin_unit")} · +{selectedBadge.reward.xp} XP
                  </span>
                </div>

                {/* Claim / Close Button */}
                {selectedBadge.isUnlocked && claimsQ.isSuccess ? (
                  claimedIds.has(selectedBadge.id) ? (
                    <button
                      type="button"
                      disabled
                      className="w-full py-3 rounded-2xl bg-emerald-500/20 text-emerald-400 font-bold text-xs flex items-center justify-center gap-2 border border-emerald-500/30 opacity-80"
                    >
                      <Check className="w-4 h-4" /> {t("badge_reward_claimed")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={claiming !== null}
                      onClick={() => handleClaimReward(selectedBadge)}
                      className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {claiming
                          ? t("badge_reward_claiming")
                          : t("badge_reward_claim_coins").replace("{c}", String(selectedBadge.reward.coins))}
                      </span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedBadge(null)}
                    className="w-full py-3 rounded-2xl bg-slate-800 text-slate-300 font-bold text-xs hover:bg-slate-700 transition-all"
                  >
                    {t("prf_got_it")}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </AnimatePresence>
  );
}

export const BadgesModal = School21BadgesModal;
