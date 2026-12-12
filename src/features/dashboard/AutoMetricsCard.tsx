// Kundalik: avtomatik uyqu (Health Connect) va ekran vaqti (UsageStats) — faqat o'qish.
// Bugun (Android) — jonli qiymat; o'tgan kunlar va veb — health_logs dagi saqlangan qiymat.
//
// Ruxsatlar birinchi ishga tushganda so'raladi (PermissionsPrimer). Bu yerda
// faqat qiymatlar ko'rinadi; ruxsat berilmagan ko'rsatkichning plitkasi
// bosilsa — o'sha ruxsat qayta so'raladi (ko'rsatmalar paneli yo'q).
import { useEffect, useRef, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { toast } from "sonner";
import { Moon, Smartphone } from "lucide-react";
import {
  readAutoMetrics,
  requestScreenTimePermission,
  requestSleepPermission,
  openHealthConnectInstall,
  openHealthConnectSettings,
} from "../../services/autoMetricsService";
import { formatHoursMinutes } from "../../utils/autoMetrics";
import { useLang } from "../../store/LangContext";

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
    queryFn: () => readAutoMetrics(),
    enabled: native && isToday,
    staleTime: 60_000,
    meta: { persist: false },
  });
  const live = isToday ? liveQ.data : undefined;

  // Sozlamalardan qaytganda darhol qayta o'qiymiz
  const pending = useRef<Pending>(null);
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

  const screenOff = !!live && !live.screenGranted;
  const sleepOff = !!live && (live.sleepStatus === "denied" || live.sleepStatus === "unavailable");

  async function connectScreen() {
    pending.current = "screen";
    await requestScreenTimePermission();
  }

  async function connectSleep() {
    pending.current = "sleep";
    if (live?.sleepStatus === "unavailable") {
      await openHealthConnectInstall();
      return;
    }
    const startedAt = Date.now();
    const granted = await requestSleepPermission();
    // Android ikki rad etishdan keyin tizim oynasini ko'rsatmaydi — tugma
    // "hech narsa qilmayotgandek" bo'lmasin: Health Connect sozlamalari ochiladi
    if (!granted && Date.now() - startedAt < 700) {
      toast.info(t("health_hc_settings_hint"));
      await openHealthConnectSettings();
    }
    await queryClient.invalidateQueries({ queryKey: key });
  }

  // Ruxsat bor, lekin Health Connect'ga hech kim uyqu yozmagan (odatda
  // Samsung Health → Health Connect sinxronlashi o'chiq)
  async function explainNoData() {
    toast.info(t("auto_nodata_hint"));
    await openHealthConnectSettings();
  }

  return (
    <div className="card-surface p-4 space-y-3">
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
          note={sleepMin != null ? null : sleepOff ? t("auto_tap_connect") : live?.sleepStatus === "nodata" ? `${t("auto_note_nodata")} · ${t("auto_note_setup")}` : null}
          onClick={sleepMin != null ? undefined : sleepOff ? connectSleep : live?.sleepStatus === "nodata" ? explainNoData : undefined}
        />
        <MetricTile
          tone="rose"
          icon={<Smartphone className="w-3.5 h-3.5" />}
          label={t("auto_screen")}
          value={fmt(screenMin)}
          note={screenOff && screenMin == null ? t("auto_tap_connect") : null}
          onClick={screenOff && screenMin == null ? connectScreen : undefined}
        />
      </div>

      {!native && <p className="text-[10.5px] text-slate-500">{t("auto_web_hint")}</p>}
    </div>
  );
}

function MetricTile({ tone, icon, label, value, note, onClick }: {
  tone: "indigo" | "rose"; icon: ReactNode; label: string; value: string; note: string | null; onClick?: () => void;
}) {
  const cls = tone === "indigo"
    ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-300"
    : "bg-rose-500/10 border-rose-500/20 text-rose-300";
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-[11px] font-semibold">
        {icon} {label}
      </span>
      <p className="mt-1 font-mono text-lg font-bold text-white">{value}</p>
      {note && <p className={`text-[10px] font-semibold mt-0.5 ${onClick ? "text-emerald-400" : "text-slate-400"}`}>{note}</p>}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={`rounded-2xl border px-3 py-2.5 min-h-11 text-left active:scale-[0.98] transition-transform ${cls}`}>
      {body}
    </button>
  ) : (
    <div className={`rounded-2xl border px-3 py-2.5 ${cls}`}>{body}</div>
  );
}
