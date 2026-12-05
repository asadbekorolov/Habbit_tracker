// Tahlil — "Halollik indeksi va Telefon nazorati" kartasi.
// Ma'lumot: useIntegrityAudit (services/integrityAudit.ts).
import { Hourglass, Loader2, Moon, ShieldAlert, ShieldCheck, Smartphone, Zap, type LucideIcon } from "lucide-react";
import type { AnalyticsData } from "../useAnalyticsData";
import type { AuditFlag, FlagKind } from "../../../services/integrityAudit";
import type { TKey } from "../../../utils/i18n";

const KIND_META: Record<FlagKind, { icon: LucideIcon; label: TKey }> = {
  BURST_CHECK: { icon: Zap, label: "integ_kind_burst" },
  LATE_NIGHT_DUMP: { icon: Moon, label: "integ_kind_late" },
  DISTRACTION_CONFLICT: { icon: Smartphone, label: "integ_kind_conflict" },
  SCREEN_TIME_EXCUSE: { icon: Hourglass, label: "integ_kind_excuse" },
};

function fill(s: string, vars: Record<string, string | number>) {
  return Object.entries(vars).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(String(v)), s);
}

function shortDate(d: string) {
  return `${d.slice(8, 10)}.${d.slice(5, 7)}`;
}

export function IntegrityCard({ s }: { s: AnalyticsData }) {
  const { t, integrity } = s;
  const { state, loading, enablePhoneControl } = integrity;
  const { score, flags, counts, warning, supported, granted, usage } = state;
  const today = usage[0]?.date === s.today ? usage[0] : null;

  const flagText = (f: AuditFlag) => {
    const d = f.details || {};
    const habit = String(d.habit || "");
    const base = { date: shortDate(f.date), at: String(d.at ?? ""), n: Number(d.count ?? 0), s: Number(d.seconds ?? 0), habit, m: Number(d.minutes ?? 0) };
    switch (f.kind) {
      case "BURST_CHECK": return fill(t("integ_flag_burst"), base);
      case "LATE_NIGHT_DUMP": return fill(t("integ_flag_late"), base);
      case "DISTRACTION_CONFLICT": return fill(t("integ_flag_conflict"), base);
      default: return fill(t("integ_flag_excuse"), base);
    }
  };

  const tone = warning
    ? { border: "border-rose-500/40", bg: "bg-rose-950/20", text: "text-rose-300", bar: "bg-rose-500", Icon: ShieldAlert }
    : { border: "border-emerald-500/25", bg: "bg-emerald-500/5", text: "text-emerald-300", bar: "bg-emerald-500", Icon: ShieldCheck };

  return (
    <section className={`rounded-3xl border ${tone.border} p-4 sm:p-5 space-y-4`} style={{ background: "var(--app-bg)" }} aria-label={t("integ_title")}>
      {/* Sarlavha va indeks */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center border ${tone.border} ${tone.bg}`}>
            <tone.Icon className={`w-5 h-5 ${tone.text}`} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white leading-tight">{t("integ_title")}</h3>
            <p className="text-[11px] text-slate-400 leading-snug">{t("integ_sub")}</p>
          </div>
        </div>
        <div className="text-right shrink-0">
          {score === null ? (
            <span className="text-[11px] text-slate-500">{t("integ_no_data")}</span>
          ) : (
            <span className={`text-3xl font-black font-mono ${tone.text}`}>{score}%</span>
          )}
          {loading && <Loader2 className="w-3.5 h-3.5 text-slate-500 animate-spin ml-auto mt-1" />}
        </div>
      </div>

      {score !== null && (
        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div className={`h-full ${tone.bar} transition-all duration-500`} style={{ width: `${score}%` }} />
        </div>
      )}

      {warning && (
        <p className={`text-xs font-semibold ${tone.text} rounded-2xl border ${tone.border} ${tone.bg} px-3 py-2`}>{t("integ_warning")}</p>
      )}

      {/* Shubhali belgilar */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{t("integ_flags")}</span>
          <span className="text-xs font-bold font-mono text-white">{flags.length}</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(KIND_META) as FlagKind[]).map((k) => {
            const { icon: Icon, label } = KIND_META[k];
            const n = counts[k] || 0;
            return (
              <div key={k} className={`flex items-center gap-2 px-2.5 py-2 rounded-2xl border ${n ? "border-rose-500/30 bg-rose-950/20" : "border-slate-800 bg-slate-900/50"}`}>
                <Icon className={`w-3.5 h-3.5 shrink-0 ${n ? "text-rose-300" : "text-slate-500"}`} />
                <span className="text-[11px] text-slate-300 leading-tight flex-1 min-w-0">{t(label)}</span>
                <span className={`text-xs font-bold font-mono ${n ? "text-rose-300" : "text-slate-500"}`}>{n}</span>
              </div>
            );
          })}
        </div>
        {flags.length > 0 && (
          <ul className="mt-2.5 space-y-1.5">
            {flags.slice(0, 3).map((f) => (
              <li key={f.key} className="text-[11px] text-slate-300 leading-snug pl-3 border-l-2 border-rose-500/40">{flagText(f)}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Telefon nazorati */}
      <div className="pt-3 border-t border-slate-800/80">
        <div className="flex items-center gap-2 mb-2">
          <Smartphone className="w-4 h-4 text-emerald-400" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{t("integ_phone_title")}</span>
        </div>
        {!supported ? (
          <p className="text-xs text-slate-500">{t("integ_phone_web")}</p>
        ) : !granted ? (
          <div className="space-y-2.5">
            <p className="text-[11px] text-slate-400 leading-snug">{t("integ_phone_hint")}</p>
            <button
              type="button"
              onClick={() => void enablePhoneControl()}
              className="w-full h-11 rounded-2xl bg-emerald-500 text-slate-950 text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
            >
              <Smartphone className="w-4 h-4" /> {t("integ_phone_enable")}
            </button>
          </div>
        ) : today && today.topApps.length > 0 ? (
          <div className="space-y-2">
            <p className="text-[11px] text-slate-500">{t("integ_top_apps")}</p>
            {today.topApps.slice(0, 3).map((a) => {
              const max = today.topApps[0].minutes || 1;
              return (
                <div key={a.name}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className={`truncate ${a.distraction ? "text-rose-300" : "text-slate-200"}`}>{a.name}</span>
                    <span className="font-mono font-bold text-slate-300 shrink-0 ml-2">{a.minutes} {t("integ_min")}</span>
                  </div>
                  <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                    <div className={`h-full ${a.distraction ? "bg-rose-500/80" : "bg-emerald-500/70"}`} style={{ width: `${Math.round((a.minutes / max) * 100)}%` }} />
                  </div>
                </div>
              );
            })}
            <p className="text-[11px] tabular-nums text-slate-400 pt-1">{fill(t("integ_distraction"), { n: today.distractionMinutes })}</p>
          </div>
        ) : (
          <p className="text-xs text-slate-500">{t("integ_no_usage")}</p>
        )}
      </div>
    </section>
  );
}
