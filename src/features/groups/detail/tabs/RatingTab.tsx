// Guruh — "Reyting": hafta / oy / umumiy, bitta ball ta'rifi
// (1 tasdiqlangan bajarilish = 1 ball). Oy — to'liq hisobot va rasm.
import { Trophy, Coins, Info, EyeOff } from "lucide-react";
import { UserBadge } from "../../../../components/UserBadge";
import { nameInitials } from "../../../../utils/publicName";
import type { RatingPeriod } from "../../../../utils/groupScore";
import type { GroupDetailState } from "../useGroupDetail";
import { StatsTab } from "./StatsTab";
import { BadgesCard, TeamStandingsCard } from "../compete/CompeteParts";

const MEDAL = ["#FBBF24", "#94A3B8", "#B45309"];

export function RatingTab({ s }: { s: GroupDetailState }) {
  const { profile, t, ranking, rankingTopPoints, ratingPeriod, setRatingPeriod, weekWinner, weekWinnerName, onUserClick, isAdmin, ratingMode, ratingLimited } = s;
  const periods: { id: RatingPeriod; label: string }[] = [
    { id: "week", label: t('groups_period_week') },
    { id: "month", label: t('groups_period_month') },
    { id: "all", label: t('groups_period_all') },
  ];
  const top = rankingTopPoints;
  const modeLabel = ratingMode === "top3" ? t('groups_rating_mode_top3') : t('groups_rating_mode_self');
  // "Faqat o'z natijasi" rejimida g'olib nomi ham ko'rsatilmaydi (o'zim bo'lmasam)
  const showWinner = !!weekWinner && (!ratingLimited || ratingMode !== "self" || weekWinner.user_id === profile.id);

  return (
    <div className="flex flex-col gap-3">
      {showWinner && weekWinner && (
        <div className="card-surface flex items-center gap-3 p-3.5"
          style={{ background: "rgba(251,191,36,0.08)", border: "1px solid rgba(251,191,36,0.3)" }}>
          <Trophy size={20} className="text-amber-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t('group_week_winner_prefix')}</p>
            <p className="text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>
              {weekWinnerName}{weekWinner.user_id === profile.id ? ` ${t('lb_you')}` : ""}
            </p>
          </div>
          <span className="flex items-center gap-1 text-sm font-bold font-mono text-amber-400 shrink-0">
            +{weekWinner.reward} <Coins size={14} />
          </span>
        </div>
      )}

      <p className="text-[11px] px-1 flex items-start gap-1.5" style={{ color: "var(--muted-foreground)" }}>
        <Info size={12} className="shrink-0 mt-0.5" /> {t('groups_score_rule')}
      </p>

      {ratingMode !== "full" && (
        <p className="text-[11px] px-1 flex items-start gap-1.5" style={{ color: "var(--muted-foreground)" }}>
          <EyeOff size={12} className="shrink-0 mt-0.5" />
          {(isAdmin ? t('groups_rating_admin_note') : t('groups_rating_limited_note')).replace('{mode}', modeLabel)}
        </p>
      )}

      <div role="tablist" className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-white/[0.04] border border-white/[0.06]">
        {periods.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={ratingPeriod === p.id} onClick={() => setRatingPeriod(p.id)}
            className={`h-10 rounded-xl text-xs font-medium transition-colors ${
              ratingPeriod === p.id ? "bg-white/[0.1] text-[var(--foreground)]" : "text-[var(--muted-foreground)]"}`}>
            {p.label}
          </button>
        ))}
      </div>

      <TeamStandingsCard s={s} />

      {ratingPeriod === "month" ? (
        <StatsTab s={s} />
      ) : ranking.every((r) => r.points === 0) ? (
        <div className="card-surface p-8 flex flex-col items-center gap-2">
          <Trophy size={28} style={{ color: "var(--muted-foreground)" }} />
          <p className="text-sm text-center" style={{ color: "var(--muted-foreground)" }}>
            {ratingPeriod === "week" ? t('group_week_empty') : t('groups_no_approved')}
          </p>
        </div>
      ) : (
        ranking.map((entry) => {
          const isMe = entry.userId === profile.id;
          return (
            <button key={entry.userId} type="button" onClick={() => onUserClick?.(entry.userId)}
              className="card-surface flex items-center gap-3 p-3.5 text-left w-full"
              style={isMe ? { background: "rgb(var(--brand-light-rgb) / 0.06)", border: "1px solid rgb(var(--brand-light-rgb) / 0.25)" } : undefined}>
              <div className="w-7 flex justify-center shrink-0">
                {entry.rank <= 3 && entry.points > 0
                  ? <Trophy size={17} style={{ color: MEDAL[entry.rank - 1] }} strokeWidth={2.5} />
                  : <span className="text-xs font-bold font-mono opacity-50" style={{ color: "var(--foreground)" }}>{entry.rank}</span>}
              </div>
              <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden"
                style={{ background: entry.color, color: "#0B0F17" }}>
                {entry.avatarUrl ? <img src={entry.avatarUrl} alt="" className="w-9 h-9 object-cover" /> : nameInitials(entry.name)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium flex items-center gap-1.5 min-w-0" style={{ color: isMe ? "var(--color-emerald-400)" : "var(--foreground)" }}>
                  <span className="truncate">{entry.name}</span>
                  {isMe && <span className="shrink-0">{t('lb_you')}</span>}
                  <UserBadge active={entry.hasStar} size={12} />
                </p>
                <div className="h-1.5 mt-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                  <div className="h-full rounded-full"
                    style={{ width: `${Math.round((entry.points / top) * 100)}%`, background: isMe ? "var(--color-emerald-400)" : "rgba(255,255,255,0.25)" }} />
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-bold font-mono" style={{ color: isMe ? "var(--color-emerald-400)" : "var(--foreground)" }}>{entry.points}</p>
                <p className="text-[10px]" style={{ color: "var(--muted-foreground)" }}>{t('groups_points')}</p>
              </div>
            </button>
          );
        })
      )}

      <BadgesCard s={s} />
    </div>
  );
}
