import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles, WandSparkles, Loader2,
  ChevronDown, ChevronUp, Bell, BellOff, Plus, Clock,
  AlertTriangle
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useLang } from '../store/LangContext';
import { Sheet, sheetBtn } from './Sheet';
import { WeekdayPicker } from "./WeekdayPicker";
import { normalizeDays } from "../utils/weekdays";
import { CustomTimePickerModal } from './CustomTimePickerModal';
import { HabitIconPicker, HabitIconBadge, useAutoHabitIcon } from './HabitIconPicker';


interface AddHabitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (habit: any) => Promise<void>;
  initialData?: any;
}

export const AddHabitModal: React.FC<AddHabitModalProps> = ({
  isOpen, onClose, onAdd, initialData
}) => {
  const { t } = useLang();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [newName, setNewName] = useState(initialData?.name || "");
  // Ikonka nom yozilayotganda o'zi tanlanadi (qo'lda bosilmaguncha)
  const icon = useAutoHabitIcon(initialData?.emoji);
  const newEmoji = icon.emoji;
  const [newType, setNewType] = useState<"positive" | "negative">(initialData?.type || "positive");
  const [metricType, setMetricType] = useState<"check" | "count" | "time">(
    initialData?.unit === "daqiqa" ? "time" : (initialData?.target_value > 1 || initialData?.unit ? "count" : "check")
  );
  const [newTarget, setNewTarget] = useState<number>(initialData?.target_value || 1);
  const [newUnit, setNewUnit] = useState(initialData?.unit || "");
  const [newStartTime, setNewStartTime] = useState(initialData?.scheduled_start?.slice(0, 5) || "");
  const [newEndTime, setNewEndTime] = useState(initialData?.scheduled_end?.slice(0, 5) || "");
  const [newDescription, setNewDescription] = useState(initialData?.description || "");
  const [newReminderEnabled, setNewReminderEnabled] = useState(!!initialData?.reminder);
  const [newReminderTime, setNewReminderTime] = useState(initialData?.reminder || "09:00");
  const [timePickerTarget, setTimePickerTarget] = useState<'start' | 'end' | 'reminder' | null>(null);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(normalizeDays(initialData?.days_of_week));

  useEffect(() => {
    if (isOpen) {
      setNewName(initialData?.name || "");
      icon.reset(initialData?.emoji);
      setNewType(initialData?.type || "positive");
      setMetricType(
        initialData?.unit === "daqiqa" ? "time" : (initialData?.target_value > 1 || initialData?.unit ? "count" : "check")
      );
      setNewTarget(initialData?.target_value || 1);
      setNewUnit(initialData?.unit || "");
      setNewStartTime(initialData?.scheduled_start?.slice(0, 5) || "");
      setNewEndTime(initialData?.scheduled_end?.slice(0, 5) || "");
      setNewDescription(initialData?.description || "");
      setNewReminderEnabled(!!initialData?.reminder);
      setNewReminderTime(initialData?.reminder || "09:00");
      setDaysOfWeek(normalizeDays(initialData?.days_of_week));
      setError("");
    }
  }, [initialData, isOpen]);

  const handleAdd = async () => {
    if (!newName.trim()) return;
    setSaving(true);
    setError("");
    try {
      let targetVal = 1, unitVal = "";
      if (metricType === "count") { targetVal = newTarget || 1; unitVal = newUnit.trim(); }
      if (metricType === "time")  { targetVal = newTarget || 5; unitVal = "daqiqa"; }

      await onAdd({
        name: newName.trim(),
        emoji: newEmoji,
        type: newType,
        target_value: targetVal,
        unit: unitVal,
        scheduledStart: newStartTime || undefined,
        scheduledEnd: newEndTime || undefined,
        description: newDescription.trim() || undefined,
        reminder: newReminderEnabled && Capacitor.isNativePlatform() ? newReminderTime : undefined,
        daysOfWeek: normalizeDays(daysOfWeek),
      });
      onClose();
    } catch (e: any) {
      setError(e?.message || t('habits_add_error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Sheet
        open={isOpen}
        onClose={onClose}
        icon={<Sparkles className="w-5 h-5" />}
        title={initialData ? t('groups_edit_habit') : t('habits_new')}
        footer={
          <button
            type="button"
            onClick={handleAdd}
            disabled={saving || !newName.trim()}
            className={sheetBtn.primary}
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : (initialData ? <Check size={18} /> : <Plus size={18} />)}
            {initialData ? t('save') : t('add')}
          </button>
        }
      >
            <div className="space-y-6">
              {/* Type Switcher */}
              <div className="flex p-1 bg-slate-100 dark:bg-white/5 rounded-2xl border border-slate-200 dark:border-white/5">
                {(["positive", "negative"] as const).map((typ) => (
                  <button
                    key={typ}
                    onClick={() => { setNewType(typ); }}
                    className="flex-1 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all"
                    style={{
                      background: newType === typ ? (typ === "positive" ? "rgb(var(--brand-rgb)/0.2)" : "rgba(244, 63, 94, 0.2)") : "transparent",
                      color: newType === typ ? (typ === "positive" ? ("var(--brand)") : ("#F43F5E")) : ("rgba(255,255,255,0.4)"),
                    }}
                  >
                    {typ === "positive" ? t('habits_positive_tab') : t('habits_negative_tab')}
                  </button>
                ))}
              </div>

              {/* Dribbble-style Icon Picker */}
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-3 text-slate-500">{t('habits_catalog_title')}</p>
                <HabitIconPicker value={newEmoji} onPick={icon.pick} />
              </div>

              {/* Inputs */}
              <div className="space-y-4">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest mb-2 block text-slate-500">{t('habits_custom_name')}</label>
                  <div className="relative">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <HabitIconBadge value={newEmoji} />
                    </span>
                    <input
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl pl-14 pr-4 py-3.5 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-slate-900 dark:text-white transition-all"
                      placeholder={t('habits_custom_name_ph')}
                      value={newName}
                      onChange={(e) => { setNewName(e.target.value); icon.onNameChange(e.target.value); }}
                    />
                  </div>
                  {icon.suggested && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-400">
                      <WandSparkles size={12} className="shrink-0" /> {t('habits_icon_auto')}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest mb-2 block text-slate-500">{t('habits_schedule')}</label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTimePickerTarget('start')}
                        className="flex-1 min-h-10 py-2 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold transition-all hover:border-emerald-500/50"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Clock className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
                          <span className={newStartTime ? 'font-mono' : undefined}>{newStartTime || t('habits_start_time')}</span>
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTimePickerTarget('end')}
                        className="flex-1 min-h-10 py-2 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold transition-all hover:border-emerald-500/50"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Clock className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
                          <span className={newEndTime ? 'font-mono' : undefined}>{newEndTime || t('habits_end_time')}</span>
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest mb-2 block text-slate-500">{t('habits_measure')}</label>
                    <div className="flex gap-1 bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
                      {[
                        { key: 'check' as const, label: t('hab_metric_check') },
                        { key: 'count' as const, label: t('hab_metric_count') },
                        { key: 'time' as const, label: t('hab_metric_time') },
                      ].map(({ key, label }) => (
                        <button key={key} type="button" onClick={() => setMetricType(key)} className={`flex-1 min-h-10 py-2 rounded-lg text-[10px] font-bold uppercase transition-all ${metricType === key ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Hafta kunlari (052) */}
                <WeekdayPicker value={daysOfWeek} onChange={setDaysOfWeek} />

                {/* Eslatma — faqat mobil ilovada (vebda mahalliy bildirishnoma yo'q) */}
                {Capacitor.isNativePlatform() && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${newReminderEnabled ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-500' : 'bg-slate-500/10 text-slate-500'}`}>
                        {newReminderEnabled ? <Bell size={16} /> : <BellOff size={16} />}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{t('habits_reminder')}</p>
                        <p className="text-[10px] text-slate-500">{t('habits_reminder_hint')}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={newReminderEnabled}
                      aria-label={t('habits_reminder')}
                      onClick={() => setNewReminderEnabled(!newReminderEnabled)}
                      className="shrink-0 h-11 w-12 flex items-center"
                    >
                      <span className={`w-12 h-6 rounded-full relative transition-colors ${newReminderEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'}`}>
                        <motion.span
                          animate={{ x: newReminderEnabled ? 26 : 4 }}
                          className="absolute top-1 left-0 w-4 h-4 rounded-full bg-white shadow-sm"
                        />
                      </span>
                    </button>
                  </div>

                  <AnimatePresence>
                    {newReminderEnabled && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="pt-2 border-t border-slate-200 dark:border-white/5 flex items-center justify-between"
                      >
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">{t('tp_title')}</span>
                        <button
                          type="button"
                          onClick={() => setTimePickerTarget('reminder')}
                          className="min-h-11 py-1.5 px-3 rounded-xl bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 flex items-center gap-2 text-xs font-mono font-bold text-slate-900 dark:text-white hover:border-emerald-500/50 transition-all"
                        >
                          <Clock className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
                          <span>{newReminderTime || "09:00"}</span>
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                )}

                {metricType !== 'check' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="w-full max-w-full overflow-hidden box-border"
                  >
                    <label className="text-[10px] font-black uppercase tracking-widest mb-2 block text-slate-500">
                      {metricType === 'time' ? t('habits_goal_min') : t('habits_goal_count')}
                    </label>
                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => setNewTarget(prev => Math.max(metricType === 'time' ? 5 : 1, prev - (metricType === 'time' ? 5 : 1)))}
                        aria-label={t('tp_down')}
                        className="shrink-0 w-12 h-12 flex items-center justify-center rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-white active:scale-95 transition-all shadow-sm dark:shadow-none"
                      >
                        <ChevronDown size={20} />
                      </button>

                      <div className="flex-1 min-w-0 flex items-center gap-2 px-2">
                        <input
                          type="number"
                          className="min-w-0 flex-1 text-center font-mono font-bold text-xl bg-white dark:bg-black/30 rounded-xl py-2.5 px-3 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white outline-none focus:border-emerald-500 transition-all shadow-inner dark:shadow-none"
                          value={newTarget === 0 ? "" : newTarget}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setNewTarget(e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)))}
                        />
                        {metricType === 'count' && (
                          <input
                            className="w-20 text-center text-xs font-bold bg-white dark:bg-white/5 rounded-xl py-2 px-2 border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 outline-none"
                            placeholder={t('habits_unit_ph_short')}
                            value={newUnit}
                            onChange={(e) => setNewUnit(e.target.value)}
                          />
                        )}
                        {metricType === 'time' && <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">{t('hab_min_label')}</span>}
                      </div>

                      <button
                        type="button"
                        onClick={() => setNewTarget(prev => prev + (metricType === 'time' ? 5 : 1))}
                        aria-label={t('tp_up')}
                        className="shrink-0 w-12 h-12 flex items-center justify-center rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-white active:scale-95 transition-all shadow-sm dark:shadow-none"
                      >
                        <ChevronUp size={20} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>

              {error && <p className="text-xs text-rose-500 text-center"><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
            </div>
      </Sheet>

      <CustomTimePickerModal
        isOpen={timePickerTarget !== null}
        initialTime={
          timePickerTarget === 'start' ? newStartTime : timePickerTarget === 'end' ? newEndTime : newReminderTime
        }
        title={
          timePickerTarget === 'start' ? t('habits_start_time') : timePickerTarget === 'end' ? t('habits_end_time') : t('tp_reminder')
        }
        onSave={(timeStr) => {
          if (timePickerTarget === 'start') setNewStartTime(timeStr);
          if (timePickerTarget === 'end') setNewEndTime(timeStr);
          if (timePickerTarget === 'reminder') setNewReminderTime(timeStr);
        }}
        onClear={
          timePickerTarget === 'start' ? (newStartTime ? () => setNewStartTime('') : undefined)
          : timePickerTarget === 'end' ? (newEndTime ? () => setNewEndTime('') : undefined)
          : () => setNewReminderEnabled(false)
        }
        onClose={() => setTimePickerTarget(null)}
      />
    </>
  );
};

function Check(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
