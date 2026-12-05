// Ilovaning yagona oyna (sheet/dialog) ko'rinishi.
// Telefonda — pastdan chiqadigan varaq, kattaroq ekranda — markazda.
// Hamma oynalar bir xil: fon, burchak, qatlam (z-index), pastki xavfsiz zona,
// yopish tugmasi (Android "orqaga" uchun data-modal-close-trigger), Escape,
// sahifa aylanishini to'xtatish.
import { useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useScrollLock } from "../hooks/useScrollLock";
import { useLang } from "../store/LangContext";

export type SheetTone = "brand" | "danger" | "warning" | "neutral";

const TONE: Record<SheetTone, string> = {
  brand: "bg-emerald-500/15 text-emerald-400",
  danger: "bg-rose-500/15 text-rose-400",
  warning: "bg-amber-500/15 text-amber-400",
  neutral: "bg-white/[0.06] text-slate-300",
};

// Ochiq oynalar to'plami: Escape faqat eng ustidagisini yopadi
const openStack: string[] = [];

const SIZE = { sm: "sm:max-w-sm", md: "sm:max-w-md", lg: "sm:max-w-lg", xl: "sm:max-w-2xl" } as const;

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** Sarlavha ostidagi qisqa izoh */
  description?: ReactNode;
  /** Sarlavha yonidagi belgi (lucide ikonka elementi) */
  icon?: ReactNode;
  tone?: SheetTone;
  /** "sheet" — telefonda pastdan; "dialog" — doim markazda (tasdiqlash oynalari) */
  variant?: "sheet" | "dialog";
  size?: keyof typeof SIZE;
  /** O'lchamni to'liq almashtirish (masalan "sm:max-w-3xl") */
  widthClass?: string;
  /** false — fon bosilsa/Escape/orqaga yopilmaydi (masalan, saqlanayotganda) */
  dismissible?: boolean;
  hideClose?: boolean;
  /** Pastki qotirilgan qism (tugmalar) — aylanmaydi */
  footer?: ReactNode;
  children?: ReactNode;
  /** Ichki qism uchun qo'shimcha klasslar (standart: px-5 pb-5) */
  bodyClassName?: string;
  className?: string;
  /** Sarlavha bo'lmasa — ekran o'quvchi uchun nom */
  ariaLabel?: string;
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  icon,
  tone = "brand",
  variant = "sheet",
  size = "md",
  widthClass,
  dismissible = true,
  hideClose = false,
  footer,
  children,
  bodyClassName = "px-5 pb-5",
  className = "",
  ariaLabel,
}: SheetProps) {
  const { t } = useLang();
  const titleId = useId();
  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    openStack.push(titleId);
    return () => {
      const i = openStack.lastIndexOf(titleId);
      if (i >= 0) openStack.splice(i, 1);
    };
  }, [open, titleId]);

  useEffect(() => {
    if (!open || !dismissible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openStack[openStack.length - 1] === titleId) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, dismissible, onClose, titleId]);

  if (typeof document === "undefined") return null;
  const isSheet = variant === "sheet";
  const hasHeader = Boolean(title || icon || !hideClose);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-label={title ? undefined : ariaLabel}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => dismissible && onClose()}
          className={`fixed inset-0 z-[90] flex justify-center bg-black/70 backdrop-blur-sm overscroll-contain touch-none ${
            isSheet ? "items-end sm:items-center sm:p-4" : "items-center p-4"
          }`}
        >
          <motion.div
            initial={isSheet ? { y: "100%" } : { opacity: 0, scale: 0.95, y: 12 }}
            animate={isSheet ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isSheet ? { y: "100%" } : { opacity: 0, scale: 0.95, y: 12 }}
            transition={isSheet ? { type: "spring", damping: 30, stiffness: 320 } : { duration: 0.18, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${widthClass ?? (isSheet ? SIZE[size] : "")} flex flex-col max-h-[88dvh] bg-surface text-slate-100 border border-white/[0.08] shadow-2xl shadow-black/60 ${
              isSheet
                ? "rounded-t-[28px] sm:rounded-[28px] border-b-0 sm:border-b pb-[env(safe-area-inset-bottom)] sm:pb-0"
                : `${widthClass ? "" : "max-w-sm"} rounded-[28px]`
            } ${className}`}
          >
            {isSheet && <div aria-hidden className="sm:hidden mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/15" />}

            {hasHeader && (
              <div className="flex items-start gap-3 px-5 pt-4 pb-3 shrink-0">
                {icon && (
                  <span className={`w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center ${TONE[tone]}`}>{icon}</span>
                )}
                <div className="flex-1 min-w-0 self-center">
                  {title && <h2 id={titleId} className="text-base font-semibold text-white leading-snug">{title}</h2>}
                  {description && <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">{description}</p>}
                </div>
                {!hideClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={!dismissible}
                    data-modal-close-trigger
                    aria-label={t("close")}
                    className="w-10 h-10 -mr-1.5 shrink-0 rounded-2xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] active:scale-95 transition disabled:opacity-40"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>
            )}

            <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y ${hasHeader ? "" : "pt-5"} ${bodyClassName}`}>
              {children}
            </div>

            {footer && <div className="shrink-0 px-5 pt-3 pb-5 border-t border-white/[0.06]">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Oyna ichidagi asosiy/ikkinchi darajali tugmalar uchun yagona uslub */
export const sheetBtn = {
  primary:
    "h-12 w-full rounded-2xl bg-emerald-500 text-slate-950 text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-60",
  secondary:
    "h-12 w-full rounded-2xl bg-white/[0.06] text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-60",
  danger:
    "h-12 w-full rounded-2xl bg-rose-500 text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-60",
} as const;
