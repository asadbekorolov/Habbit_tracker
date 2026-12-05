// Kundalik: avtomatik uyqu (Health Connect) va ekran vaqti (UsageStats) — faqat o'qish.
// Bugun (Android) — jonli qiymat; o'tgan kunlar va veb — health_logs dagi saqlangan qiymat.
//
// Har bir ko'rsatkich o'z holatini aytadi va nima qilish kerakligini qadamma-qadam
// ko'rsatadi. Foydalanuvchi sozlamalardan qaytganda (resume) karta o'zi yangilanadi.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { toast } from "sonner";
import { Moon, Smartphone, ShieldCheck, Download, Settings2, RefreshCw, Loader2 } from "lucide-react";
import {
  readAutoMetrics,
  requestScreenTimePermission,
  requestSleepPermission,
  openHealthConnectSettings,
  openHealthConnectInstall,
  type AutoMetrics,
} from "../../services/autoMetricsService";
import { formatHoursMinutes } from "../../utils/autoMetrics";
import { useLang } from "../../store/LangContext";
import type { TKey } from "../../utils/i18n";

interface AutoMetricsCardProps {
  userId: string;
  isToday: boolean;
  /** health_logs dagi saqlangan qiymatlar (soat) */
  storedSleepHours?: number;
  storedScreenHours?: number;
}

type Pending = "screen" | "sleep" | null;

export function AutoMetricsCard({ userId, isToday, storedSleepHours, storedScreenHours }: AutoMetricsCardProps) {
  const { t, lang } = useLang();
  const queryClient = useQueryClient();
  const native = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  const key = ["autoMetrics", userId];

  const liveQ = useQuery({
    queryKey: key,
    queryFn: readAutoMetrics,
    enabled: native && isToday,
    staleTime: 60_000,
    meta: { persist: false },
  });
  const live = isToday ? liveQ.data : undefined;

  // Sozlamalardan qaytganda darhol qayta o'qiymiz
  const pending = useRef<Pending>(null);
  const [sleepDialogFailed, setSleepDialogFailed] = useState(false);
  const [busy, setBusy] = useState<Pending>(null);
  useEffect(() => {
    if (!native || !isToday) return;
    const h = CapacitorApp.addListener("resume", () => {
      queryClient.invalidateQueries({ queryKey: key });
    });
    return () => { h.then((x) => x.remove()).catch(() => {}); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native, isToday, userId]);

  // Ulangan paytni foydalanuvchiga aytamiz
  useEffect(() => {
    if (!live) return;
    if (pending.current === "screen" && live.screenGranted) {
      toast.success(t("auto_screen_connected"));
      pending.current = null;
    } else if (pending.current === "sleep" && (live.sleepStatus === "ok" || live.sleepStatus === "nodata")) {
      toast.success(t("auto_sleep_connected"));
      pending.current = null;
    }
  }, [live, t]);

  const sleepMin = live?.sleepMinutes ?? (storedSleepHours != null ? Math.round(storedSleepHours * 60) : null);
  const screenMin = live?.screenMinutes ?? (storedScreenHours != null ? Math.round(storedScreenHours * 60) : null);
  const fmt = (m: number | null) => (m == null ? "—" : formatHoursMinutes(m, lang));

  async function connectScreen() {
    pending.current = "screen";
    await requestScreenTimePermission();
  }

  async function connectSleep() {
    pending.current = "sleep";
    setBusy("sleep");
    const ok = await requestSleepPermission();
    setBusy(null);
    setSleepDialogFailed(!ok);
    await queryClient.invalidateQueries({ queryKey: key });
  }

  async function recheck() {
    setBusy("sleep");
    await queryClient.invalidateQueries({ queryKey: key });
    setBusy(null);
  }

  const screenStatus = !live ? null : live.screenGranted ? null : "denied";
  const sleepStatus = !live ? null : live.sleepStatus === "ok" ? null : live.sleepStatus;

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-[rgba(22,27,34,0.85)] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">{t("auto_metrics_title")}</p>
        {live?.supported && (live.screenGranted || live.sleepStatus === "ok") && (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> {t("auto_live")}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <MetricTile
          tone="indigo"
          icon={<Moon className="w-3.5 h-3.5" />}
          label={t("auto_sleep")}
          value={fmt(sleepMin)}
          note={sleepStatus && sleepMin == null ? t(SLEEP_NOTE[sleepStatus]) : null}
        />
        <MetricTile
          tone="rose"
          icon={<Smartphone className="w-3.5 h-3.5" />}
          label={t("auto_screen")}
          value={fmt(screenMin)}
          note={screenStatus && screenMin == null ? t("auto_note_off") : null}
        />
      </div>

      {screenStatus === "denied" && (
        <SetupPanel
          title={t("auto_screen_setup_title")}
          steps={[t("auto_screen_step1"), t("auto_screen_step2"), t("auto_screen_step3")]}
        >
          <ActionButton primary icon={<ShieldCheck className="w-4 h-4" />} onClick={connectScreen}>
            {t("auto_screen_grant")}
          </ActionButton>
        </SetupPanel>
      )}

      {sleepStatus === "unavailable" && (
        <SetupPanel title={t("auto_sleep_setup_title")} text={t("auto_sleep_unavailable")}>
          <ActionButton primary icon={<Download className="w-4 h-4" />} onClick={() => { pending.current = "sleep"; void openHealthConnectInstall(); }}>
            {t("auto_hc_install")}
          </ActionButton>
        </SetupPanel>
      )}

      {sleepStatus === "denied" && (
        <SetupPanel title={t("auto_sleep_setup_title")} text={t("auto_sleep_denied")}>
          <ActionButton primary busy={busy === "sleep"} icon={<ShieldCheck className="w-4 h-4" />} onClick={connectSleep}>
            {t("auto_sleep_grant")}
          </ActionButton>
          {sleepDialogFailed && (
            <>
              <p className="text-[11px] leading-snug text-amber-300/90">{t("auto_sleep_dialog_failed")}</p>
              <ActionButton icon={<Settings2 className="w-4 h-4" />} onClick={() => { pending.current = "sleep"; void openHealthConnectSettings(); }}>
                {t("auto_hc_settings")}
              </ActionButton>
            </>
          )}
        </SetupPanel>
      )}

      {sleepStatus === "nodata" && (
        <SetupPanel
          title={t("auto_sleep_nodata_title")}
          steps={[t("auto_sleep_nodata_step1"), t("auto_sleep_nodata_step2"), t("auto_sleep_nodata_step3")]}
        >
          <div className="grid grid-cols-2 gap-2">
            <ActionButton icon={<Settings2 className="w-4 h-4" />} onClick={() => void openHealthConnectSettings()}>
              {t("auto_hc_settings")}
            </ActionButton>
            <ActionButton busy={busy === "sleep"} icon={<RefreshCw className="w-4 h-4" />} onClick={recheck}>
              {t("auto_recheck")}
            </ActionButton>
          </div>
        </SetupPanel>
      )}

      {!native && <p className="text-[10.5px] text-slate-500">{t("auto_web_hint")}</p>}
    </div>
  );
}

const SLEEP_NOTE: Record<Exclude<AutoMetrics["sleepStatus"], "ok">, TKey> = {
  unavailable: "auto_note_off",
  denied: "auto_note_off",
  nodata: "auto_note_nodata",
};

function MetricTile({ tone, icon, label, value, note }: { tone: "indigo" | "rose"; icon: ReactNode; label: string; value: string; note: string | null }) {
  const cls = tone === "indigo"
    ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-300"
    : "bg-rose-500/10 border-rose-500/20 text-rose-300";
  return (
    <div className={`rounded-2xl border px-3 py-2.5 ${cls}`}>
      <span className="flex items-center gap-1.5 text-[11px] font-semibold">
        {icon} {label}
      </span>
      <p className="mt-1 font-mono text-lg font-bold text-white">{value}</p>
      {note && <p className="text-[10px] font-semibold text-slate-400 mt-0.5">{note}</p>}
    </div>
  );
}

function SetupPanel({ title, text, steps, children }: { title: string; text?: string; steps?: string[]; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-3 space-y-2.5">
      <p className="text-xs font-bold text-slate-100">{title}</p>
      {text && <p className="text-[11px] leading-snug text-slate-400">{text}</p>}
      {steps && (
        <ol className="space-y-1.5">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-2 text-[11px] leading-snug text-slate-400">
              <span className="w-4 h-4 shrink-0 rounded-md bg-emerald-500/15 text-emerald-400 font-mono font-bold text-[10px] flex items-center justify-center">
                {i + 1}
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      )}
      {children}
    </div>
  );
}

function ActionButton({ primary, busy, icon, onClick, children }: { primary?: boolean; busy?: boolean; icon: ReactNode; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-70 ${
        primary ? "bg-emerald-500 text-[#04120c]" : "bg-white/[0.05] border border-white/10 text-slate-200"
      }`}
    >
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}
