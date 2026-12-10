// G10 — boshqaruv va hisobot: taklif kodini yangilash, qo'shilish tartibi,
// so'rovlar kartasi, a'zo issiqlik xaritasi, odatlar holati, Excel hisobot.
import { useState } from "react";
import {
  RotateCw, Loader2, Clock, DoorOpen, CheckCircle2, Circle, UserPlus, Check, X, TrendingDown, TrendingUp,
  Activity, FileSpreadsheet, Share2, AlertTriangle,
} from "lucide-react";
import type { GroupDetailState } from "../useGroupDetail";
import { Sheet, sheetBtn } from "../../../../components/Sheet";
import { publicName, nameInitials } from "../../../../utils/publicName";
import { getTashkentToday } from "../../../../utils/date";
import { periodRange, type HeatLevel, type ReportPeriod } from "../../../../utils/groupInsights";

/** "12 dek 18:30" — Toshkent vaqti bilan */
function fmtDateTime(ts: string, t: GroupDetailState["t"]): string {
  const d = new Date(ts);
  const day = getTashkentToday(d);
  const months = t('grp_months_short').split(",");
  const time = d.toLocaleTimeString("en-GB", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit" });
  return `${Number(day.slice(8, 10))} ${months[Number(day.slice(5, 7)) - 1] || ""} ${time}`;
}

const fmtShortDate = (d: string, t: GroupDetailState["t"]) => `${Number(d.slice(8, 10))} ${t('grp_months_short').split(",")[Number(d.slice(5, 7)) - 1] || ""}`;

// ─── Taklif oynasi: muddat va kodni yangilash (F3) ─────────────

const VALIDITY: { days: number | null; key: "groups_invite_valid_forever" | "groups_invite_valid_1d" | "groups_invite_valid_7d" }[] = [
  { days: null, key: "groups_invite_valid_forever" },
  { days: 1, key: "groups_invite_valid_1d" },
  { days: 7, key: "groups_invite_valid_7d" },
];

export function InviteExpiry({ s }: { s: GroupDetailState }) {
  const { t, isAdmin, inviteExpiresAt, inviteExpired, resettingInvite, resetInvite } = s;
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<number | null>(null);

  return (
    <div className="mt-3">
      {inviteExpiresAt && (
        <p className={`text-xs flex items-center gap-1.5 ${inviteExpired ? "text-rose-400" : ""}`}
          style={inviteExpired ? undefined : { color: "var(--muted-foreground)" }}>
          {inviteExpired ? <AlertTriangle size={12} className="shrink-0" /> : <Clock size={12} className="shrink-0" />}
          {inviteExpired ? t('groups_invite_expired_note') : t('groups_invite_expires').replace('{date}', fmtDateTime(inviteExpiresAt, t))}
        </p>
      )}
      {isAdmin && !open && (
        <button type="button" onClick={() => setOpen(true)}
          className="mt-3 h-11 w-full rounded-xl text-sm font-semibold flex items-center justify-center gap-2 bg-white/[0.06]"
          style={{ color: "var(--foreground)" }}>
          <RotateCw size={15} /> {t('groups_invite_reset')}
        </button>
      )}
      {isAdmin && open && (
        <div className="mt-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
          <p className="text-xs font-medium" style={{ color: "var(--foreground)" }}>{t('groups_invite_valid_for')}</p>
          <div role="radiogroup" className="grid grid-cols-3 gap-1.5 mt-2">
            {VALIDITY.map((v) => {
              const active = days === v.days;
              return (
                <button key={v.key} type="button" role="radio" aria-checked={active} onClick={() => setDays(v.days)}
                  className={`h-10 px-1 rounded-lg text-xs font-medium border min-w-0 truncate ${
                    active ? "bg-emerald-400/15 border-emerald-400/40 text-emerald-400" : "bg-white/5 border-transparent"}`}
                  style={active ? undefined : { color: "var(--foreground)" }}>
                  {t(v.key)}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] mt-2" style={{ color: "var(--muted-foreground)" }}>{t('groups_invite_reset_desc')}</p>
          <div className="flex gap-2 mt-3">
            <button type="button" onClick={() => setOpen(false)} disabled={resettingInvite} className={sheetBtn.secondary}>
              {t('cancel_short')}
            </button>
            <button type="button" disabled={resettingInvite}
              onClick={async () => { await resetInvite(days); setOpen(false); }}
              className={sheetBtn.primary}>
              {resettingInvite ? <Loader2 size={15} className="animate-spin" /> : <RotateCw size={15} />}
              {t('groups_invite_reset')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Qo'shilish tartibi (F4) ───────────────────────────────────

export function JoinModeSheet({ s }: { s: GroupDetailState }) {
  const { t, joinMode, showJoinMode, setShowJoinMode, savingJoinMode, saveJoinMode } = s;
  return (
    <Sheet
      open={showJoinMode}
      onClose={() => setShowJoinMode(false)}
      variant="dialog"
      title={t('groups_join_mode')}
      description={t('groups_join_mode_hint')}
      icon={<DoorOpen className="w-5 h-5 text-sky-400" />}
      tone="neutral"
    >
      <div role="radiogroup" className="flex flex-col gap-2">
        {([
          ["open", t('groups_join_mode_open'), t('groups_join_mode_open_desc')],
          ["request", t('groups_join_mode_request'), t('groups_join_mode_request_desc')],
        ] as const).map(([mode, label, desc]) => {
          const active = joinMode === mode;
          return (
            <button key={mode} type="button" role="radio" aria-checked={active} disabled={savingJoinMode}
              onClick={() => saveJoinMode(mode)}
              className={`w-full flex items-start gap-3 p-3 rounded-xl text-left border disabled:opacity-60 ${
                active ? "bg-emerald-400/10 border-emerald-400/30" : "bg-white/5 border-transparent"}`}>
              {active ? <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" /> : <Circle size={18} className="shrink-0 mt-0.5" style={{ color: "var(--muted-foreground)" }} />}
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium" style={{ color: "var(--foreground)" }}>{label}</span>
                <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{desc}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

// ─── So'rovlar kartasi (sardorga) ──────────────────────────────

export function JoinRequestsCard({ s }: { s: GroupDetailState }) {
  const { t, isAdmin, joinRequests, decidingId, decideRequest } = s;
  if (!isAdmin || joinRequests.length === 0) return null;
  return (
    <div className="card-surface p-3.5" style={{ border: "1px solid rgba(56,189,248,0.25)" }}>
      <p className="text-sm font-semibold flex items-center gap-2 mb-2.5" style={{ color: "var(--foreground)" }}>
        <UserPlus size={15} className="text-sky-400 shrink-0" />
        <span className="flex-1 min-w-0 truncate">{t('groups_join_requests')}</span>
        <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-sky-400/15 text-sky-400 shrink-0">{joinRequests.length}</span>
      </p>
      <div className="flex flex-col gap-2">
        {joinRequests.map((r) => {
          const busy = decidingId === r.id;
          const p = r.profiles;
          return (
            <div key={r.id} className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full shrink-0 overflow-hidden flex items-center justify-center text-xs font-bold bg-white/10"
                style={{ color: "var(--foreground)" }}>
                {p?.avatar_url ? <img src={p.avatar_url} alt="" className="w-9 h-9 object-cover" /> : nameInitials(publicName(p))}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate" style={{ color: "var(--foreground)" }}>{publicName(p)}</p>
                <p className="text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>{fmtDateTime(r.created_at, t)}</p>
              </div>
              <button type="button" disabled={!!decidingId} onClick={() => decideRequest(r, false)} aria-label={t('reject')}
                className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center bg-rose-500/10 text-rose-400 disabled:opacity-50">
                <X size={16} />
              </button>
              <button type="button" disabled={!!decidingId} onClick={() => decideRequest(r, true)} aria-label={t('groups_req_accept')}
                className="h-10 px-3 shrink-0 rounded-xl flex items-center gap-1.5 text-xs font-semibold bg-emerald-400/15 text-emerald-400 disabled:opacity-50">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                <span className="hidden min-[380px]:inline">{t('groups_req_accept')}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── A'zo issiqlik xaritasi (G1) ───────────────────────────────

const HEAT_STYLE: Record<HeatLevel, string> = {
  before: "bg-transparent border border-dashed border-white/10",
  off: "bg-white/[0.04]",
  none: "bg-rose-400/25",
  partial: "bg-emerald-400/35",
  full: "bg-emerald-400",
};

export function MemberHeatmap({ s, userId }: { s: GroupDetailState; userId: string }) {
  const { t, insightLogs, heatmapFor, insightsError, refreshInsights } = s;
  if (!insightLogs && insightsError) {
    return (
      <button type="button" onClick={refreshInsights}
        className="w-full p-3 rounded-xl bg-white/5 flex items-center justify-center gap-1.5 h-24 text-xs" style={{ color: "var(--coral-red)" }}>
        <RotateCw size={13} className="shrink-0" /> {t('groups_load_failed_retry')}
      </button>
    );
  }
  if (!insightLogs) {
    return (
      <div className="p-3 rounded-xl bg-white/5 flex items-center justify-center h-24">
        <Loader2 size={16} className="animate-spin" style={{ color: "var(--muted-foreground)" }} />
      </div>
    );
  }
  const data = heatmapFor(userId);
  if (!data) return null;
  const today = getTashkentToday();
  const levelLabel: Record<HeatLevel, string> = {
    before: "", off: t('groups_heatmap_off'), none: t('groups_heatmap_none'),
    partial: t('groups_heatmap_partial'), full: t('groups_heatmap_full'),
  };
  return (
    <div className="p-3 rounded-xl bg-white/5">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <p className="text-xs font-medium truncate" style={{ color: "var(--foreground)" }}>{t('groups_heatmap_title')}</p>
        {data.pct !== null && (
          <p className="text-[11px] shrink-0" style={{ color: "var(--muted-foreground)" }}>
            {t('groups_heatmap_rate')} <span className="font-mono font-semibold text-emerald-400">{data.pct}%</span>
          </p>
        )}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {data.cells.map((c) => (
          <div key={c.date}
            title={c.level === "before" ? fmtShortDate(c.date, t) : `${fmtShortDate(c.date, t)} · ${levelLabel[c.level]}${c.scheduled ? ` ${c.done}/${c.scheduled}` : ""}`}
            className={`h-7 rounded-md ${HEAT_STYLE[c.level]} ${c.date === today ? "ring-1 ring-white/50" : ""}`} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2.5">
        {(["full", "partial", "none", "off"] as const).map((lv) => (
          <span key={lv} className="flex items-center gap-1 text-[10px]" style={{ color: "var(--muted-foreground)" }}>
            <span className={`w-2.5 h-2.5 rounded-sm ${HEAT_STYLE[lv]}`} /> {levelLabel[lv]}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── Odatlar holati (G2) ───────────────────────────────────────

export function HabitHealthCard({ s }: { s: GroupDetailState }) {
  const { t, isAdmin, insightLogs, habitHealthList } = s;
  if (!isAdmin || !insightLogs || habitHealthList.length === 0) return null;
  return (
    <div className="card-surface p-4">
      <p className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--foreground)" }}>
        <Activity size={15} className="text-emerald-400 shrink-0" /> {t('groups_hh_title')}
      </p>
      <p className="text-[11px] mt-0.5 mb-3" style={{ color: "var(--muted-foreground)" }}>{t('groups_hh_sub')}</p>
      <div className="flex flex-col gap-3">
        {habitHealthList.map((h) => (
          <div key={h.id}>
            <div className="flex items-center gap-2 mb-1.5 min-w-0">
              <span className="text-sm font-medium truncate flex-1 min-w-0" style={{ color: "var(--foreground)" }}>{h.name}</span>
              {h.fading && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-rose-400/15 text-rose-400 shrink-0">{t('groups_hh_fading')}</span>
              )}
              {h.trend !== null && h.trend !== 0 && (
                <span className={`flex items-center gap-0.5 text-[11px] font-mono shrink-0 ${h.trend > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                  {h.trend > 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{h.trend > 0 ? "+" : ""}{h.trend}
                </span>
              )}
              <span className="text-xs font-mono font-semibold shrink-0 w-10 text-right" style={{ color: "var(--foreground)" }}>
                {h.pct === null ? "—" : `${h.pct}%`}
              </span>
            </div>
            {h.pct === null ? (
              <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t('groups_hh_no_data')}</p>
            ) : (
              <div className="w-full h-1.5 rounded-full overflow-hidden bg-white/[0.07]">
                <div className={`h-full rounded-full ${h.fading ? "bg-rose-400" : "bg-emerald-400"}`} style={{ width: `${h.pct}%` }} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Excel hisobot (E5) ────────────────────────────────────────

const PERIODS: { id: ReportPeriod; key: "groups_report_this_week" | "groups_report_last_week" | "groups_report_this_month" | "groups_report_last_month" }[] = [
  { id: "this_week", key: "groups_report_this_week" },
  { id: "last_week", key: "groups_report_last_week" },
  { id: "this_month", key: "groups_report_this_month" },
  { id: "last_month", key: "groups_report_last_month" },
];

export function ReportButton({ s }: { s: GroupDetailState }) {
  const { t, isAdmin, setShowReport } = s;
  if (!isAdmin) return null;
  return (
    <button type="button" onClick={() => setShowReport(true)}
      className="card-surface flex items-center gap-3 p-3.5 text-left w-full">
      <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-emerald-400/10 border border-emerald-400/20">
        <FileSpreadsheet size={17} className="text-emerald-400" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t('groups_report_btn')}</span>
        <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>{t('groups_report_desc')}</span>
      </span>
      <Share2 size={16} className="shrink-0" style={{ color: "var(--muted-foreground)" }} />
    </button>
  );
}

export function ReportSheet({ s }: { s: GroupDetailState }) {
  const { t, showReport, setShowReport, reportPeriod, setReportPeriod, exporting, exportReport } = s;
  const today = getTashkentToday();
  return (
    <Sheet
      open={showReport}
      onClose={() => setShowReport(false)}
      variant="dialog"
      title={t('groups_report_btn')}
      description={t('groups_report_desc')}
      icon={<FileSpreadsheet className="w-5 h-5 text-emerald-400" />}
      tone="neutral"
      footer={
        <button type="button" onClick={exportReport} disabled={exporting} className={sheetBtn.primary}>
          {exporting ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />}
          {t('groups_report_make')}
        </button>
      }
    >
      <div role="radiogroup" className="grid grid-cols-2 gap-2">
        {PERIODS.map((p) => {
          const active = reportPeriod === p.id;
          const r = periodRange(p.id, today);
          return (
            <button key={p.id} type="button" role="radio" aria-checked={active} onClick={() => setReportPeriod(p.id)}
              className={`p-3 rounded-xl text-left border min-w-0 ${active ? "bg-emerald-400/10 border-emerald-400/30" : "bg-white/5 border-transparent"}`}>
              <span className="block text-sm font-medium truncate" style={{ color: active ? "var(--color-emerald-400)" : "var(--foreground)" }}>{t(p.key)}</span>
              <span className="block text-[11px] mt-0.5 truncate" style={{ color: "var(--muted-foreground)" }}>
                {r.from === r.to ? fmtShortDate(r.from, t) : `${fmtShortDate(r.from, t)} — ${fmtShortDate(r.to, t)}`}
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
