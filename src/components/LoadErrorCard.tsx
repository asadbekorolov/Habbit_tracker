import { CloudOff, RotateCw } from "lucide-react";
import { useLang } from "../store/LangContext";

/** Ma'lumot yuklanmadi — bo'sh holatdan farqli, qayta urinish tugmasi bilan. */
export function LoadErrorCard({ onRetry, retrying = false }: { onRetry: () => void; retrying?: boolean }) {
  const { t } = useLang();
  return (
    <div className="card-surface flex flex-col items-center justify-center p-6 text-center my-3" role="alert">
      <div className="w-12 h-12 rounded-full bg-white/[0.05] flex items-center justify-center mb-2.5 text-slate-400">
        <CloudOff className="w-6 h-6 stroke-[1.6]" />
      </div>
      <p className="text-sm font-semibold text-slate-200">{t("load_failed_title")}</p>
      <span className="text-xs text-slate-400 mt-0.5 leading-relaxed">{t("load_failed_sub")}</span>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="mt-3 min-h-[40px] px-4 rounded-xl inline-flex items-center gap-2 text-sm font-semibold active:scale-95 transition-all disabled:opacity-60"
        style={{ background: "rgb(var(--brand-light-rgb) / 0.12)", color: "var(--color-emerald-400)", border: "1px solid rgb(var(--brand-light-rgb) / 0.3)" }}
      >
        <RotateCw size={15} className={retrying ? "animate-spin" : ""} /> {t("rt_retry")}
      </button>
    </div>
  );
}

/** Ro'yxat yuklanayotganda — qatorlar shakli (bo'sh oq joy o'rniga). */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="card-surface h-[68px] animate-pulse" style={{ opacity: 1 - i * 0.2 }} />
      ))}
    </div>
  );
}
