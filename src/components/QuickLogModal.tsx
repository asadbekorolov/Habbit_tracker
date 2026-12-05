import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, Plus, Zap, Coins } from "lucide-react";
import { HabitIcon, cleanHabitName } from "./HabitIcon";
import { getHabitCategory, getCategoryTheme } from "../utils/categoryTheme";
import type { Habit } from "../services/supabase";
import { useLang } from "../store/LangContext";
import { Sheet, sheetBtn } from "./Sheet";
import { unitLabel } from "../utils/habitUnit";

interface QuickLogModalProps {
  isOpen?: boolean;
  habit: Habit;
  initialValue?: number;
  currentValue?: number;
  onSave: (value: number) => Promise<void>;
  onClose: () => void;
}

export function QuickLogModal({
  habit,
  initialValue,
  currentValue: currentValueProp,
  onSave,
  onClose,
}: QuickLogModalProps) {
  const { t } = useLang();
  const target = habit.target_value || 1;
  const initVal = initialValue ?? currentValueProp ?? 0;

  const [currentValue, setCurrentValue] = useState<number>(initVal);
  const [isEditingManually, setIsEditingManually] = useState(false);
  const [saving, setSaving] = useState(false);

  const pct = Math.min(Math.round((currentValue / target) * 100), 100);
  const category = getHabitCategory(habit.name, habit.emoji);
  const theme = getCategoryTheme(category);
  const isTime = habit.unit === "daqiqa";

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(currentValue);
      onClose();
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const addPreset = (amt: number) => {
    setCurrentValue((prev) => Math.min(target * 2, prev + amt));
  };

  const setMax = () => {
    setCurrentValue(target);
  };

  const presets = isTime ? [15, 30, 60] : (target >= 100 ? [10, 50, 100] : [1, 2, 5]);

  return (
    <Sheet
      open
      onClose={onClose}
      tone="neutral"
      icon={<HabitIcon emoji={habit.emoji} name={habit.name} size={20} noWrapper />}
      title={cleanHabitName(habit.name)}
      description={
        <span className="flex items-center gap-2 mt-0.5">
          <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">
            {habit.unit ? unitLabel(t, habit.unit) : t('pieces')}
          </span>
          <span className="flex items-center gap-1 text-[10px] font-black text-gold uppercase bg-gold/10 px-1.5 py-0.5 rounded font-mono">
            <Coins className="w-3.5 h-3.5 text-amber-400 fill-amber-400" /> {habit.type === 'negative' ? '+10' : '+1'}
          </span>
        </span>
      }
      footer={
        <div className="flex gap-3">
          <button type="button" onClick={onClose} disabled={saving} className={`${sheetBtn.secondary} flex-1`}>
            {t('cancel_short')}
          </button>
          <button type="button" onClick={handleSave} disabled={saving} className={`${sheetBtn.primary} flex-1`}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} strokeWidth={3} />}
            {t('save')}
          </button>
        </div>
      }
    >
        <div className="mb-8 text-center">
          {/* Tap-to-type input vs styled text button */}
          <div className="flex items-baseline justify-center gap-1.5 my-4">
            {isEditingManually ? (
              <input
                type="number"
                inputMode="numeric"
                value={currentValue === 0 ? "" : currentValue}
                onChange={(e) => setCurrentValue(Math.max(0, parseInt(e.target.value, 10) || 0))}
                onBlur={() => setIsEditingManually(false)}
                autoFocus
                className="w-28 text-center text-4xl font-extrabold text-slate-900 dark:text-white bg-transparent border-b-2 border-emerald-500 focus:outline-none font-mono"
                placeholder="0"
              />
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingManually(true)}
                className="text-4xl font-extrabold text-slate-900 dark:text-white hover:text-emerald-500 dark:hover:text-emerald-400 font-mono transition-colors active:scale-95 cursor-pointer"
              >
                {currentValue}
              </button>
            )}
            <span className="text-xl font-bold text-slate-400 dark:text-slate-500 font-mono">
              / {target}
            </span>
          </div>

          <div className="relative h-2.5 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden mb-2">
            <motion.div
              animate={{ width: `${pct}%` }}
              className="absolute inset-y-0 left-0 rounded-full"
              style={{ background: theme.color, boxShadow: `0 0 20px ${theme.color}44` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-600">
            <span>0%</span>
            <span style={{ color: theme.color }}>{pct}% {t('done').toLowerCase()}</span>
            <span>{target} {unitLabel(t, habit.unit)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {presets.map(amt => (
            <button
              key={amt}
              type="button"
              onClick={() => addPreset(amt)}
              className="py-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-black uppercase tracking-widest text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <Plus size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="font-mono">+{amt}</span> {isTime ? t('hab_min_short') : ''}
            </button>
          ))}
          <button
            type="button"
            onClick={setMax}
            className="py-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-xs font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            <Zap size={14} fill="currentColor" />
            {t('hab_quicklog_max')}
          </button>
        </div>
    </Sheet>
  );
}
