import { Check, Coins, Gift, Loader2 } from "lucide-react";
import { useLang } from "../store/LangContext";
import type { BadgeRewardState, BadgeRewardSummary } from "../utils/badges";

/**
 * Nishon kartasidagi tanga mukofoti:
 *  - locked  — qancha tanga berishi (intilish uchun) ko'rinib turadi;
 *  - ready   — "Olish" tugmasi;
 *  - claimed — olingan.
 */
export function BadgeRewardPill({
  coins,
  state,
  busy = false,
  onClaim,
  className = "",
}: {
  coins: number;
  state: BadgeRewardState;
  busy?: boolean;
  onClaim?: () => void;
  className?: string;
}) {
  const { t } = useLang();

  if (state === "ready" && onClaim) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={(e) => {
          e.stopPropagation();
          onClaim();
        }}
        className={`relative inline-flex items-center gap-1 px-3 min-h-9 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 text-[11px] font-black shadow-md shadow-amber-500/20 active:scale-95 transition-all disabled:opacity-70 ${className}`}
      >
        <span className="absolute inset-0 rounded-xl ring-2 ring-amber-300/60 animate-ping pointer-events-none" aria-hidden />
        {busy ? <Loader2 size={12} className="animate-spin" /> : <Coins size={12} />}
        <span>{t("badge_reward_claim")}</span>
        <span className="font-mono">+{coins}</span>
      </button>
    );
  }

  if (state === "claimed") {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold ${className}`}>
        <Check size={11} /> {t("badge_reward_claimed")}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-bold ${className}`}
      title={t("badge_reward_label")}
    >
      <Coins size={11} /> <span className="font-mono">+{coins}</span>
    </span>
  );
}

/** Olinmagan mukofotlar yoki hali olinishi mumkin bo'lgan tangalar haqida panel. */
export function BadgeRewardsBanner({
  rewards,
  busy,
  onClaimAll,
  className = "",
}: {
  rewards: BadgeRewardSummary;
  busy: boolean;
  onClaimAll: () => void;
  className?: string;
}) {
  const { t } = useLang();
  const ready = rewards.readyIds.length;

  if (ready > 0) {
    return (
      <div className={`p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-emerald-500/10 border border-amber-500/30 flex items-center gap-3 ${className}`}>
        <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
          <Gift size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white leading-tight">
            {t("badge_rewards_ready").replace("{n}", String(ready))}
          </p>
          <p className="text-xs font-mono font-bold text-amber-400 mt-0.5">
            +{rewards.readyCoins} {t("store_coin_unit")} · +{rewards.readyXp} XP
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClaimAll}
          className="shrink-0 h-10 px-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-lg shadow-amber-500/20 active:scale-95 transition-all disabled:opacity-70"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Coins size={14} />}
          {t("badge_rewards_claim_all")}
        </button>
      </div>
    );
  }

  if (rewards.lockedCoins > 0) {
    return (
      <div className={`px-4 py-3 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center gap-2.5 ${className}`}>
        <Coins size={16} className="text-amber-400 shrink-0" />
        <p className="text-xs text-slate-300 leading-snug">
          {t("badge_rewards_left").replace("{c}", String(rewards.lockedCoins))}
        </p>
      </div>
    );
  }

  return null;
}
