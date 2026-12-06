// G11 — guruh nishonlari (D8), jamoalar musobaqasi (D6), tendensiya (G3).
import { Users, CheckCheck, Award, Lock, Trophy, TrendingUp, TrendingDown, Minus, LineChart } from "lucide-react";
import type { GroupDetailState } from "../useGroupDetail";
import type { BadgeKey, BadgeView } from "../../../../utils/groupCompete";

const shortDate = (iso: string, t: GroupDetailState["t"]) => {
  const d = iso.slice(0, 10);
  return `${Number(d.slice(8, 10))} ${t('grp_months_short').split(",")[Number(d.slice(5, 7)) - 1] || ""}`;
};

const BADGE_ICON: Record<string, typeof Users> = { together: Users, total: CheckCheck, perfect: Award };
const BADGE_COLOR: Record<string, string> = { together: "#38BDF8", total: "var(--color-emerald-400)", perfect: "#FBBF24" };
const familyOf = (k: BadgeKey) => k.split("_")[0];

// ─── Nishonlar ─────────────────────────────────────────────────

function BadgeTile({ b, t }: { b: BadgeView; t: GroupDetailState["t"] }) {
  const fam = familyOf(b.key);
  const Icon = BADGE_ICON[fam] || Award;
  const color = BADGE_COLOR[fam];
  const label = t(`groups_badge_${b.key}` as any);
  return (
    <div className={`p-3 rounded-xl border min-w-0 ${b.earned ? "bg-white/[0.04] border-white/10" : "bg-white/[0.02] border-dashed border-white/10"}`}>
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: b.earned ? `color-mix(in srgb, ${color} 15%, transparent)` : "rgba(255,255,255,0.05)" }}>
          {b.earned ? <Icon size={15} style={{ color }} /> : <Lock size={13} style={{ color: "var(--muted-foreground)" }} />}
        </span>
        <p className="text-xs font-semibold leading-tight min-w-0 flex-1" style={{ color: b.earned ? "var(--foreground)" : "var(--muted-foreground)" }}>
          {label}
        </p>
        {b.key === "perfect_week" && b.count > 1 && (
          <span className="text-[11px] font-mono font-bold shrink-0" style={{ color }}>×{b.count}</span>
        )}
      </div>
      {b.progress ? (
        <div className="mt-2.5">
          <div className="h-1 rounded-full bg-white/[0.07] overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${Math.round((b.progress.value / b.progress.target) * 100)}%`, background: color }} />
          </div>
          <p className="text-[10px] font-mono mt-1" style={{ color: "var(--muted-foreground)" }}>{b.progress.value}/{b.progress.target}</p>
        </div>
      ) : (
        <p className="text-[10px] mt-2 truncate" style={{ color: "var(--muted-foreground)" }}>
          {!b.earned || !b.last ? t('groups_badge_perfect_hint')
            : b.key === "perfect_week" ? t('groups_badge_last').replace('{date}', shortDate(b.last, t)) : shortDate(b.last, t)}
        </p>
      )}
    </div>
  );
}

export function BadgesCard({ s }: { s: GroupDetailState }) {
  const { t, badges } = s;
  if (badges.length === 0) return null;
  return (
    <div className="card-surface p-3.5">
      <p className="text-sm font-semibold flex items-center gap-2 mb-2.5" style={{ color: "var(--foreground)" }}>
        <Award size={15} className="text-amber-400 shrink-0" /> {t('groups_badges_title')}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {badges.map((b) => <BadgeTile key={b.key} b={b} t={t} />)}
      </div>
    </div>
  );
}

// ─── Jamoalar musobaqasi ───────────────────────────────────────

export function TeamStandingsCard({ s }: { s: GroupDetailState }) {
  const { t, teamRows, EMOJI_MAP } = s;
  if (teamRows.length < 2) return null;
  const top = Math.max(1, ...teamRows.map((r) => r.pct ?? 0));
  return (
    <div className="card-surface p-3.5">
      <p className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--foreground)" }}>
        <Trophy size={15} className="text-amber-400 shrink-0" /> {t('groups_teams_title')}
      </p>
      <p className="text-[11px] mt-0.5 mb-3" style={{ color: "var(--muted-foreground)" }}>{t('groups_teams_sub')}</p>
      <div className="flex flex-col gap-3">
        {teamRows.map((r) => {
          const TeamIcon = (r.emoji && EMOJI_MAP[r.emoji]) || Users;
          const lead = r.rank === 1 && (r.pct ?? 0) > 0;
          return (
            <div key={r.id}>
              <div className="flex items-center gap-2 mb-1.5 min-w-0">
                <span className="w-6 text-center text-xs font-bold font-mono shrink-0" style={{ color: lead ? "#FBBF24" : "var(--muted-foreground)" }}>
                  {r.rank ?? "—"}
                </span>
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-white/[0.06]">
                  <TeamIcon size={14} className={lead ? "text-amber-400" : ""} style={lead ? undefined : { color: "var(--foreground)" }} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate" style={{ color: "var(--foreground)" }}>{r.name}</span>
                  <span className="block text-[10px]" style={{ color: "var(--muted-foreground)" }}>
                    {t('groups_team_size').replace('{n}', String(r.size))}
                  </span>
                </span>
                <span className="text-sm font-bold font-mono shrink-0" style={{ color: lead ? "#FBBF24" : "var(--foreground)" }}>
                  {r.pct === null ? "—" : `${r.pct}%`}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden ml-8">
                <div className="h-full rounded-full" style={{ width: `${Math.round(((r.pct ?? 0) / top) * 100)}%`, background: lead ? "#FBBF24" : "rgba(255,255,255,0.3)" }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Tendensiya ────────────────────────────────────────────────

export function TrendCard({ s }: { s: GroupDetailState }) {
  const { t, trend, trendChange } = s;
  if (!trend.some((w) => w.pct !== null)) return null;
  const DeltaIcon = trendChange === null || trendChange === 0 ? Minus : trendChange > 0 ? TrendingUp : TrendingDown;
  const deltaColor = trendChange === null || trendChange === 0 ? "var(--muted-foreground)" : trendChange > 0 ? "var(--color-emerald-400)" : "#F87171";
  return (
    <div className="card-surface p-4">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--foreground)" }}>
            <LineChart size={15} className="text-emerald-400 shrink-0" /> {t('groups_trend_title')}
          </p>
          <p className="text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{t('groups_trend_sub')}</p>
        </div>
        {trendChange !== null && (
          <div className="text-right shrink-0">
            <p className="text-sm font-bold font-mono flex items-center justify-end gap-1" style={{ color: deltaColor }}>
              <DeltaIcon size={14} />{trendChange > 0 ? "+" : ""}{trendChange}
            </p>
            <p className="text-[10px] max-w-[110px]" style={{ color: "var(--muted-foreground)" }}>{t('groups_trend_vs')}</p>
          </div>
        )}
      </div>
      <div className="flex items-end gap-1.5 h-28 mt-3">
        {trend.map((w) => (
          <div key={w.weekStart} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1">
            <span className="text-[9px] font-mono" style={{ color: "var(--muted-foreground)" }}>{w.pct === null ? "" : w.pct}</span>
            <div className={`w-full rounded-md ${w.partial ? "bg-emerald-400/35 border border-dashed border-emerald-400/60" : "bg-emerald-400"}`}
              style={{ height: `${Math.max(w.pct ? 4 : 0, Math.round(((w.pct ?? 0) / 100) * 80))}%` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 mt-1">
        {trend.map((w) => (
          <span key={w.weekStart} className="flex-1 min-w-0 text-center text-[9px] truncate" style={{ color: "var(--muted-foreground)" }}>
            {shortDate(w.weekStart, t)}
          </span>
        ))}
      </div>
      <p className="text-[10px] mt-2" style={{ color: "var(--muted-foreground)" }}>{t('groups_trend_partial')}</p>
    </div>
  );
}
