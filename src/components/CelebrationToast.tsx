// Kichik tabrik xabari: "bugun hammasi bajarildi", "N kunlik seriya".
// Pastda, menyu ustida chiqadi — yuqoridagi XP/tanga qatorini yopmaydi.
// Bosilsa yopiladi; pastdagi chiziq qancha vaqt qolganini ko'rsatadi.
import { useEffect, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

const TONES = {
  emerald: {
    border: "border-emerald-400/25",
    glow: "shadow-[0_12px_40px_-12px_rgba(16,185,129,0.45)]",
    icon: "bg-emerald-500/15 text-emerald-400",
    badge: "bg-emerald-500/10 text-emerald-300",
    bar: "bg-emerald-400/70",
  },
  orange: {
    border: "border-orange-400/25",
    glow: "shadow-[0_12px_40px_-12px_rgba(249,115,22,0.45)]",
    icon: "bg-orange-500/15 text-orange-400",
    badge: "bg-orange-500/10 text-orange-300",
    bar: "bg-orange-400/70",
  },
} as const;

export interface CelebrationToastProps {
  tone: keyof typeof TONES;
  icon: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  /** O'ng tomondagi raqam (masalan "6/6") — mono shriftda */
  badge?: ReactNode;
  /** ms */
  duration: number;
  onClose: () => void;
}

export function CelebrationToast({ tone, icon: Icon, title, subtitle, badge, duration, onClose }: CelebrationToastProps) {
  const s = TONES[tone];

  useEffect(() => {
    const id = window.setTimeout(onClose, duration);
    return () => window.clearTimeout(id);
  }, [duration, onClose]);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.98, transition: { duration: 0.18 } }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      className="fixed inset-x-4 z-50 mx-auto max-w-sm bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-8"
    >
      <button
        type="button"
        onClick={onClose}
        className={`relative w-full overflow-hidden flex items-center gap-3 rounded-[22px] border ${s.border} ${s.glow} bg-slate-900/95 backdrop-blur-xl pl-2.5 pr-3 py-2.5 text-left`}
      >
        <motion.span
          initial={{ scale: 0.4, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 16, delay: 0.08 }}
          className={`shrink-0 w-11 h-11 rounded-2xl flex items-center justify-center ${s.icon}`}
        >
          <Icon className="w-[22px] h-[22px] stroke-[2.25]" />
        </motion.span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-tight text-white truncate">{title}</span>
          {subtitle && <span className="block mt-0.5 text-xs text-slate-400 truncate">{subtitle}</span>}
        </span>
        {badge != null && (
          <span className={`shrink-0 rounded-xl px-2.5 py-1 font-mono text-sm font-semibold ${s.badge}`}>{badge}</span>
        )}
        <motion.span
          aria-hidden="true"
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: duration / 1000, ease: "linear" }}
          style={{ originX: 0 }}
          className={`absolute left-0 right-0 bottom-0 h-[2px] ${s.bar}`}
        />
      </button>
    </motion.div>
  );
}
