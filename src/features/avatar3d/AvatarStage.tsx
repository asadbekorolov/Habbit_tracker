// Bosh sahifa — 3D avatar sahnasi. three.js alohida yuklanadi; shu paytgacha
// (yoki WebGL ishlamasa) jins + BMI rasmi ko'rinadi.
//  - Holat: navbatdagi odat ikonkasiga qarab (shtanga — mashq, kitob — o'qish,
//    tomchi — suv ichish...), lekin faqat o'sha odat vaqti kelganda
//    (activityForNow); aks holda vaqtga qarab (tong, kun, tunda — dam olish)
//  - Odat belgilansa — g'alaba; avatarni bossangiz — tasodifiy harakat
//  - Pastda: 4 ta kuch va jami kuch (062), bosilsa — Do'kon → Skillar
//    (CHARACTER_STATS_ENABLED o'chiq bo'lsa — ko'rsatilmaydi va so'ralmaydi)
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity, BookOpen, Coffee, Droplets, Dumbbell, Flower2, Footprints, GraduationCap, Monitor, Moon,
  Music, PenTool, Apple, Sparkles, Sunrise, Trophy, Zap, type LucideIcon,
} from "lucide-react";
import type { Profile } from "../../services/supabase";
import { useLang } from "../../store/LangContext";
import { useCharacterAvatar } from "../../hooks/useCharacterAvatar";
import { useCharacterStats } from "../../hooks/useCharacterStats";
import { CHARACTER_STATS_ENABLED } from "../../config/features";
import { CharacterSprite } from "../../components/character/CharacterSprite";
import { STAT_KINDS, STAT_LABEL_KEY } from "../../utils/characterStats";
import type { TKey } from "../../utils/i18n";
import { activityForNow, habitActivityOf, type HabitActivity } from "../../utils/habitActivity";
import { tashkentMinutes } from "../../utils/characterState";
import { stateForActivity, stateForContext, type AvatarAction } from "./clips";

const Avatar3DCanvas = lazy(() => import("./Avatar3DCanvas"));

type Meta = { icon: LucideIcon; label: TKey };

/** Vaqtga qarab holat (odat ikonkasi hech narsa demasa) */
const STATE_META: Record<ReturnType<typeof stateForContext> | "guard" | "celebrate", Meta> = {
  idle: { icon: Activity, label: "avatar_state_idle" },
  pushup: { icon: Dumbbell, label: "avatar_state_workout" },
  stretch: { icon: Sunrise, label: "avatar_state_stretch" },
  rest: { icon: Moon, label: "avatar_state_rest" },
  guard: { icon: Zap, label: "avatar_state_guard" },
  celebrate: { icon: Trophy, label: "avatar_state_celebrate" },
};

/** Navbatdagi odat harakati */
const ACTIVITY_META: Record<HabitActivity, Meta> = {
  workout: { icon: Dumbbell, label: "avatar_state_workout" },
  run: { icon: Footprints, label: "avatar_state_run" },
  read: { icon: BookOpen, label: "avatar_state_read" },
  learn: { icon: GraduationCap, label: "avatar_state_learn" },
  write: { icon: PenTool, label: "avatar_state_write" },
  meditate: { icon: Flower2, label: "avatar_state_meditate" },
  pray: { icon: Sparkles, label: "avatar_state_pray" },
  drink: { icon: Droplets, label: "avatar_state_drink" },
  tea: { icon: Coffee, label: "avatar_state_tea" },
  eat: { icon: Apple, label: "avatar_state_eat" },
  sleep: { icon: Moon, label: "avatar_state_sleep" },
  morning: { icon: Sunrise, label: "avatar_state_stretch" },
  code: { icon: Monitor, label: "avatar_state_code" },
  music: { icon: Music, label: "avatar_state_music" },
};

const TAP_ACTIONS: AvatarAction[] = ["wave", "punch", "celebrate"];

interface AvatarStageProps {
  profile: Profile;
  nextHabitName?: string | null;
  /** Navbatdagi odat ikonkasi (habits.emoji: Lucide nomi yoki eski emoji) */
  nextHabitIcon?: string | null;
  /** Navbatdagi odat vaqti ("HH:MM") — harakat faqat shu oynada ko'rsatiladi */
  nextHabitStart?: string | null;
  nextHabitEnd?: string | null;
  /** Har oshganda — g'alaba (odat belgilandi) */
  celebrateKey?: number;
  footer?: ReactNode;
  onOpenStats?: () => void;
}

export function AvatarStage({ profile, nextHabitName, nextHabitIcon, nextHabitStart, nextHabitEnd, celebrateKey = 0, footer, onOpenStats }: AvatarStageProps) {
  const { t } = useLang();
  const look = useCharacterAvatar({ profile, activeHabitName: nextHabitName });
  const { stats } = useCharacterStats(CHARACTER_STATS_ENABLED ? profile.id : null);
  // Daqiqa sayin yangilanadi: harakat navbatdagi odatga emas, HOZIRGI vaqtga mos
  const [nowMin, setNowMin] = useState(() => tashkentMinutes());
  useEffect(() => {
    const id = window.setInterval(() => setNowMin(tashkentMinutes()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const activity = activityForNow(habitActivityOf(nextHabitIcon, nextHabitName), nowMin, nextHabitStart, nextHabitEnd);
  const timeState = stateForContext(look.contextState);
  const state = activity ? stateForActivity(activity) : timeState;

  const [use3d, setUse3d] = useState(true);
  const [action, setAction] = useState<{ key: number; name: AvatarAction | null }>({ key: 0, name: null });
  const [celebrating, setCelebrating] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const tapIdx = useRef(0);

  const trigger = useCallback((name: AvatarAction) => {
    setAction((a) => ({ key: a.key + 1, name }));
    if (name === "celebrate") {
      setCelebrating(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCelebrating(false), 1400);
    }
  }, []);

  useEffect(() => { if (celebrateKey > 0) trigger("celebrate"); }, [celebrateKey, trigger]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const meta = celebrating ? STATE_META.celebrate : activity ? ACTIVITY_META[activity] : STATE_META[timeState];
  const Icon = meta.icon;
  const sprite = (
    <div className="absolute left-1/2 -translate-x-1/2 bottom-2 h-[88%] w-1/2 animate-breathe">
      <CharacterSprite src={look.spriteSrc} imgClassName="object-contain object-bottom" fallbackClassName="w-16 h-16" />
    </div>
  );

  return (
    <section className="relative rounded-3xl overflow-hidden border border-slate-800/80 shadow-xl" style={{ background: "var(--app-bg)" }}>
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(ellipse 60% 55% at 50% 60%, rgb(var(--brand-rgb)/0.20), rgb(var(--brand-rgb)/0.05) 55%, transparent 75%)" }}
      />

      {/* Avatar */}
      <button
        type="button"
        onClick={() => trigger(TAP_ACTIONS[tapIdx.current++ % TAP_ACTIONS.length])}
        aria-label={t("avatar_tap_hint")}
        className="relative block w-full h-60 sm:h-72 cursor-pointer"
      >
        {use3d ? (
          <Suspense fallback={sprite}>
            <Avatar3DCanvas
              gender={look.gender}
              bmi={look.bmi}
              state={state}
              actionKey={action.key}
              action={action.name}
              onFail={() => setUse3d(false)}
            />
          </Suspense>
        ) : (
          sprite
        )}
      </button>

      {/* Holat va jami kuch */}
      <div className="absolute left-3 right-3 top-3 flex items-start justify-between gap-2 pointer-events-none">
        <span
          aria-live="polite"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-md text-[11px] font-semibold ${
            celebrating ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200" : "bg-slate-950/70 border-emerald-500/30 text-emerald-300"
          }`}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          {t(meta.label)}
        </span>
        {CHARACTER_STATS_ENABLED && (
          <span className="px-2.5 py-1 rounded-full bg-slate-950/70 border border-amber-500/30 text-[11px] font-bold text-amber-300">
            {t("avatar_power")} <span className="font-mono">{stats.power || "—"}</span>
          </span>
        )}
      </div>

      {/* Kuchlar */}
      {CHARACTER_STATS_ENABLED && (
      <button
        type="button"
        onClick={onOpenStats}
        className="relative w-full grid grid-cols-4 gap-1.5 px-3 pb-3 pt-1 text-left cursor-pointer"
        aria-label={t("avatar_open_skills")}
      >
        {STAT_KINDS.map((k) => (
          <span key={k} className="flex flex-col items-center rounded-2xl bg-slate-900/70 border border-slate-800 py-1.5">
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">{t(STAT_LABEL_KEY[k])}</span>
            <span className="text-sm font-black font-mono text-white leading-tight">
              {stats.total[k] || "—"}
              {stats.skillBonus[k] > 0 && <span className="text-[10px] text-emerald-400 ml-0.5">+{stats.skillBonus[k]}</span>}
            </span>
          </span>
        ))}
      </button>
      )}

      {footer && <div className="relative px-3 pb-3 -mt-1">{footer}</div>}
    </section>
  );
}
