// Xavfli amal uchun ikonka-tugma: birinchi bosishda qizarib "Tasdiqlash"
// deydi, ikkinchi bosishda bajaradi (3 soniyada o'z holiga qaytadi).
import type { LucideIcon } from "lucide-react";
import { Loader2 } from "lucide-react";
import { useConfirmTap } from "../hooks/useConfirmTap";
import { useLang } from "../store/LangContext";

export function ConfirmIconButton({
  icon: Icon,
  label,
  onConfirm,
  busy = false,
}: {
  icon: LucideIcon;
  label: string;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const { t } = useLang();
  const { isArmed, tap } = useConfirmTap();
  const armed = isArmed("x");

  return (
    <button
      type="button"
      aria-label={armed ? `${label}: ${t("confirm_tap")}` : label}
      title={label}
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation();
        tap("x", onConfirm);
      }}
      className={`h-10 shrink-0 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold transition-all disabled:opacity-50 ${
        armed
          ? "px-3 bg-rose-500/15 text-rose-400 border border-rose-500/40"
          : "w-10 text-rose-400/70 hover:text-rose-400 hover:bg-rose-500/10"
      }`}
    >
      {busy ? <Loader2 size={15} className="animate-spin" /> : <Icon size={15} />}
      {armed && <span className="whitespace-nowrap">{t("confirm_tap")}</span>}
    </button>
  );
}
