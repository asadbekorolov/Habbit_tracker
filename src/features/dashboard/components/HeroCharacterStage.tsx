// Bosh sahifa va Profildagi personaj sahnasi: 2D qatlamli personaj, holat
// kapsulasi va (odat belgilanganda) 900 ms g'alaba. Kiyim o'zgarsa yoki odat
// belgilansa — darhol (React Query keshi va window hodisasi orqali).
import type { ReactNode } from "react";
import { Activity, Footprints, Moon, Shirt, Sunrise, Trophy, type LucideIcon } from "lucide-react";
import type { Profile } from "../../../services/supabase";
import { useLang } from "../../../store/LangContext";
import { useCharacterAvatar } from "../../../hooks/useCharacterAvatar";
import { useCelebration } from "../../../utils/characterEvents";
import { POSE_LABEL_KEY, type CharacterPose } from "../../../utils/characterState";
import { IdrokCharacter2D } from "../../../components/character/IdrokCharacter2D";

const POSE_ICON: Record<CharacterPose, LucideIcon> = {
  idle: Activity,
  shoe_tie: Footprints,
  morning_stretch: Sunrise,
  resting: Moon,
  celebrate: Trophy,
};

interface HeroCharacterStageProps {
  profile: Profile;
  /** Navbatdagi odat nomi (sport bo'lsa — krossovka bog'lash pozasi) */
  nextHabitName?: string | null;
  /** Pastdagi xabar kapsulasi */
  footer?: ReactNode;
  /** "Kiyimlar" tugmasi bosilganda */
  onOpenWardrobe?: () => void;
  /** Ramkasiz (Profil kartochkasi ichida) */
  frameless?: boolean;
  className?: string;
}

export function HeroCharacterStage({ profile, nextHabitName, footer, onOpenWardrobe, frameless, className = "h-60" }: HeroCharacterStageProps) {
  const { t } = useLang();
  const look = useCharacterAvatar({ profile, activeHabitName: nextHabitName });
  const celebration = useCelebration();
  const pose: CharacterPose = celebration.active ? "celebrate" : look.contextState;
  const Icon = POSE_ICON[pose];

  return (
    <section
      className={`relative overflow-hidden ${frameless ? "" : "rounded-3xl border border-slate-800/80 shadow-xl"} ${className}`}
      style={{ background: "#090d16" }}
    >
      <div className={`absolute inset-x-0 top-1 ${footer ? "bottom-11" : "bottom-1"}`}>
        <IdrokCharacter2D
          gender={look.gender}
          bodyTier={look.bodyTier}
          loadout={look.loadout}
          pose={pose}
          celebrateKey={celebration.key}
          className="w-full h-full"
        />
      </div>

      <div className="absolute left-3 top-3 right-3 flex items-start justify-between gap-2 pointer-events-none">
        <span
          aria-live="polite"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-md text-[11px] font-semibold transition-colors ${
            pose === "celebrate"
              ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200"
              : "bg-slate-950/70 border-emerald-500/30 text-emerald-300"
          }`}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          {t(POSE_LABEL_KEY[pose])}
        </span>
        <span className="px-2 py-1 rounded-full bg-slate-950/70 border border-slate-700/60 text-[10px] font-mono font-bold text-slate-300">
          BMI {look.bmiFormatted}
        </span>
      </div>

      {onOpenWardrobe && (
        <button
          type="button"
          onClick={onOpenWardrobe}
          aria-label={t("wear_open_wardrobe")}
          className="absolute right-3 top-11 w-9 h-9 rounded-2xl bg-slate-950/70 border border-emerald-500/30 text-emerald-300 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
        >
          <Shirt className="w-4 h-4" />
        </button>
      )}

      {footer && <div className="absolute left-3 right-3 bottom-2.5 flex items-center gap-2">{footer}</div>}
    </section>
  );
}
