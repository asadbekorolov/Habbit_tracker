// Odat ikonkasini tanlash (shaxsiy va guruh odatlari oynalari uchun umumiy).
// Foydalanuvchi nom yozayotganda ikonka nomga qarab o'zi tanlanadi
// (utils/habitIconSuggest.ts). Ikonkani qo'lda bossa — boshqa tegmaymiz.
import { useCallback, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen, Dumbbell, Footprints, Droplets, MoonStar, Bed, Sunrise, Languages,
  GraduationCap, Laptop, Leaf, PenTool, Utensils, Apple, Coffee, Pill, Users, Phone,
  Wallet, Music, Smartphone, Gamepad2, Cigarette, Brain, Moon, Sun, Target, Zap,
  Activity, Flame, Shield, Heart, Trophy, Sparkles,
} from 'lucide-react';
import { suggestHabitIcon } from '../utils/habitIconSuggest';

export const DEFAULT_HABIT_ICON = 'Sparkles';

// Klass satrlari to'liq yozilgan — Tailwind ularni manbadan topishi uchun
export const HABIT_ICON_PALETTE = [
  { key: 'BookOpen', Icon: BookOpen, bg: 'bg-amber-100 dark:bg-amber-950/60', text: 'text-amber-600 dark:text-amber-400', ring: 'ring-amber-400' },
  { key: 'Dumbbell', Icon: Dumbbell, bg: 'bg-emerald-100 dark:bg-emerald-950/60', text: 'text-emerald-600 dark:text-emerald-400', ring: 'ring-emerald-400' },
  { key: 'Footprints', Icon: Footprints, bg: 'bg-orange-100 dark:bg-orange-950/60', text: 'text-orange-600 dark:text-orange-400', ring: 'ring-orange-400' },
  { key: 'Droplets', Icon: Droplets, bg: 'bg-cyan-100 dark:bg-cyan-950/60', text: 'text-cyan-600 dark:text-cyan-400', ring: 'ring-cyan-400' },
  { key: 'MoonStar', Icon: MoonStar, bg: 'bg-teal-100 dark:bg-teal-950/60', text: 'text-teal-600 dark:text-teal-400', ring: 'ring-teal-400' },
  { key: 'Bed', Icon: Bed, bg: 'bg-indigo-100 dark:bg-indigo-950/60', text: 'text-indigo-600 dark:text-indigo-400', ring: 'ring-indigo-400' },
  { key: 'Sunrise', Icon: Sunrise, bg: 'bg-orange-100 dark:bg-orange-950/60', text: 'text-orange-500 dark:text-orange-300', ring: 'ring-orange-300' },
  { key: 'Languages', Icon: Languages, bg: 'bg-sky-100 dark:bg-sky-950/60', text: 'text-sky-600 dark:text-sky-400', ring: 'ring-sky-400' },
  { key: 'GraduationCap', Icon: GraduationCap, bg: 'bg-violet-100 dark:bg-violet-950/60', text: 'text-violet-600 dark:text-violet-400', ring: 'ring-violet-400' },
  { key: 'Laptop', Icon: Laptop, bg: 'bg-cyan-100 dark:bg-cyan-950/60', text: 'text-cyan-700 dark:text-cyan-300', ring: 'ring-cyan-300' },
  { key: 'Leaf', Icon: Leaf, bg: 'bg-green-100 dark:bg-green-950/60', text: 'text-green-600 dark:text-green-400', ring: 'ring-green-400' },
  { key: 'PenTool', Icon: PenTool, bg: 'bg-blue-100 dark:bg-blue-950/60', text: 'text-blue-600 dark:text-blue-400', ring: 'ring-blue-400' },
  { key: 'Utensils', Icon: Utensils, bg: 'bg-yellow-100 dark:bg-yellow-950/60', text: 'text-yellow-600 dark:text-yellow-400', ring: 'ring-yellow-400' },
  { key: 'Apple', Icon: Apple, bg: 'bg-red-100 dark:bg-red-950/60', text: 'text-red-600 dark:text-red-400', ring: 'ring-red-400' },
  { key: 'Coffee', Icon: Coffee, bg: 'bg-amber-100 dark:bg-amber-900/40', text: 'text-amber-700 dark:text-amber-400', ring: 'ring-amber-500' },
  { key: 'Pill', Icon: Pill, bg: 'bg-fuchsia-100 dark:bg-fuchsia-950/60', text: 'text-fuchsia-600 dark:text-fuchsia-400', ring: 'ring-fuchsia-400' },
  { key: 'Users', Icon: Users, bg: 'bg-rose-100 dark:bg-rose-950/60', text: 'text-rose-600 dark:text-rose-400', ring: 'ring-rose-400' },
  { key: 'Phone', Icon: Phone, bg: 'bg-sky-100 dark:bg-sky-950/60', text: 'text-sky-700 dark:text-sky-300', ring: 'ring-sky-300' },
  { key: 'Wallet', Icon: Wallet, bg: 'bg-rose-100 dark:bg-rose-950/60', text: 'text-rose-600 dark:text-rose-400', ring: 'ring-rose-400' },
  { key: 'Music', Icon: Music, bg: 'bg-pink-100 dark:bg-pink-950/60', text: 'text-pink-600 dark:text-pink-400', ring: 'ring-pink-400' },
  { key: 'Smartphone', Icon: Smartphone, bg: 'bg-slate-100 dark:bg-slate-800/60', text: 'text-slate-600 dark:text-slate-400', ring: 'ring-slate-400' },
  { key: 'Gamepad2', Icon: Gamepad2, bg: 'bg-indigo-100 dark:bg-indigo-950/60', text: 'text-indigo-600 dark:text-indigo-400', ring: 'ring-indigo-400' },
  { key: 'Cigarette', Icon: Cigarette, bg: 'bg-stone-100 dark:bg-stone-800/60', text: 'text-stone-600 dark:text-stone-400', ring: 'ring-stone-400' },
  { key: 'Brain', Icon: Brain, bg: 'bg-purple-100 dark:bg-purple-950/60', text: 'text-purple-600 dark:text-purple-400', ring: 'ring-purple-400' },
  { key: 'Moon', Icon: Moon, bg: 'bg-indigo-100 dark:bg-indigo-950/60', text: 'text-indigo-600 dark:text-indigo-400', ring: 'ring-indigo-400' },
  { key: 'Sun', Icon: Sun, bg: 'bg-orange-100 dark:bg-orange-950/60', text: 'text-orange-600 dark:text-orange-400', ring: 'ring-orange-400' },
  { key: 'Target', Icon: Target, bg: 'bg-purple-100 dark:bg-purple-950/60', text: 'text-purple-600 dark:text-purple-400', ring: 'ring-purple-400' },
  { key: 'Zap', Icon: Zap, bg: 'bg-yellow-100 dark:bg-yellow-950/60', text: 'text-yellow-600 dark:text-yellow-400', ring: 'ring-yellow-400' },
  { key: 'Activity', Icon: Activity, bg: 'bg-teal-100 dark:bg-teal-950/60', text: 'text-teal-600 dark:text-teal-400', ring: 'ring-teal-400' },
  { key: 'Flame', Icon: Flame, bg: 'bg-red-100 dark:bg-red-950/60', text: 'text-red-600 dark:text-red-400', ring: 'ring-red-400' },
  { key: 'Shield', Icon: Shield, bg: 'bg-gray-100 dark:bg-gray-800/60', text: 'text-gray-600 dark:text-gray-400', ring: 'ring-gray-400' },
  { key: 'Heart', Icon: Heart, bg: 'bg-pink-100 dark:bg-pink-950/60', text: 'text-pink-600 dark:text-pink-400', ring: 'ring-pink-400' },
  { key: 'Trophy', Icon: Trophy, bg: 'bg-amber-100 dark:bg-amber-950/60', text: 'text-amber-600 dark:text-amber-400', ring: 'ring-amber-400' },
  { key: 'Sparkles', Icon: Sparkles, bg: 'bg-emerald-100 dark:bg-emerald-950/60', text: 'text-emerald-600 dark:text-emerald-400', ring: 'ring-emerald-400' },
] as const;

export function paletteEntry(key: string) {
  return HABIT_ICON_PALETTE.find((p) => p.key === key) ?? HABIT_ICON_PALETTE[HABIT_ICON_PALETTE.length - 1];
}

/**
 * Ikonka holati: `auto` — hali foydalanuvchi tanlamagan, nomga qarab o'zgaradi.
 * Tahrirlashda umumiy ikonka (Sparkles) bo'lsa ham avtomatik rejimda boshlanadi.
 */
export function useAutoHabitIcon(initial?: string | null) {
  const start = initial || DEFAULT_HABIT_ICON;
  const [emoji, setEmoji] = useState(start);
  const [auto, setAuto] = useState(start === DEFAULT_HABIT_ICON);
  const [suggested, setSuggested] = useState(false);

  const reset = useCallback((init?: string | null) => {
    const s = init || DEFAULT_HABIT_ICON;
    setEmoji(s);
    setAuto(s === DEFAULT_HABIT_ICON);
    setSuggested(false);
  }, []);

  const onNameChange = useCallback((name: string) => {
    if (!auto) return;
    const s = suggestHabitIcon(name);
    setEmoji(s ?? DEFAULT_HABIT_ICON);
    setSuggested(!!s);
  }, [auto]);

  const pick = useCallback((key: string) => {
    setEmoji(key);
    setAuto(false);
    setSuggested(false);
  }, []);

  return { emoji, suggested, reset, onNameChange, pick };
}

export function HabitIconPicker({ value, onPick }: { value: string; onPick: (key: string) => void }) {
  return (
    <div className="grid grid-cols-6 gap-2 my-3">
      {HABIT_ICON_PALETTE.map(({ key, Icon, bg, text, ring }) => {
        const on = value === key;
        return (
          <motion.button
            key={key}
            type="button"
            aria-label={key}
            aria-pressed={on}
            onClick={() => onPick(key)}
            animate={{ scale: on ? 1.08 : 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            className={`h-11 rounded-xl flex items-center justify-center transition-[opacity,box-shadow] ${bg} ${text} ${
              on ? `ring-2 ${ring} shadow-md` : 'opacity-75 hover:opacity-100'
            }`}
          >
            <Icon className="w-5 h-5 stroke-[2]" />
          </motion.button>
        );
      })}
    </div>
  );
}

/** Nom maydoni ichidagi joriy ikonka — o'zgarganda yengil "sakraydi" */
export function HabitIconBadge({ value }: { value: string }) {
  const { Icon, bg, text } = paletteEntry(value);
  return (
    <motion.span
      key={value}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 24 }}
      className={`w-8 h-8 rounded-lg flex items-center justify-center ${bg} ${text}`}
    >
      <Icon className="w-4 h-4 stroke-[2.25]" />
    </motion.span>
  );
}
