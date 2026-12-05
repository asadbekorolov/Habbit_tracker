import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles, WandSparkles, X, Loader2,
  ChevronDown, ChevronUp,
  AlertTriangle
} from 'lucide-react';
import { useLang } from '../store/LangContext';
import { useScrollLock } from '../hooks/useScrollLock';
import { HabitIconPicker, HabitIconBadge, useAutoHabitIcon } from './HabitIconPicker';


interface AddGroupHabitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (habit: any) => Promise<void>;
  initialData?: any;
}

export const AddGroupHabitModal: React.FC<AddGroupHabitModalProps> = ({
  isOpen, onClose, onAdd, initialData
}) => {
  const { t } = useLang();
  useScrollLock(isOpen);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [newName, setNewName] = useState(initialData?.name || "");
  const icon = useAutoHabitIcon(initialData?.emoji);
  const newEmoji = icon.emoji;
  const [newType, setNewType] = useState<"positive" | "negative">(initialData?.type || "positive");
  const [newMetricType, setNewMetricType] = useState<"check" | "count" | "time">(
    initialData?.unit === "daqiqa" ? "time" : (initialData?.target_value > 1 || initialData?.unit ? "count" : "check")
  );
  const [newTarget, setNewTarget] = useState<number>(initialData?.target_value || 1);
  const [newUnit, setNewUnit] = useState(initialData?.unit || "");

  // Oyna har safar ochilganda (yoki boshqa odat tahrirga olinganda) forma
  // o'sha odat ma'lumoti bilan qayta to'ldiriladi — aks holda komponent
  // doim o'rnatilgani uchun avvalgi qiymatlar qolib ketardi.
  const { reset: resetIcon } = icon;
  useEffect(() => {
    if (!isOpen) return;
    setNewName(initialData?.name || "");
    resetIcon(initialData?.emoji);
    setNewType(initialData?.type || "positive");
    setNewMetricType(initialData?.unit === "daqiqa" ? "time" : (initialData?.target_value > 1 || initialData?.unit ? "count" : "check"));
    setNewTarget(initialData?.target_value || 1);
    setNewUnit(initialData?.unit || "");
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialData?.id]);

  const handleAdd = async () => {
    if (!newName.trim()) return;
    setSaving(true);
    setError("");
    try {
      const targetValue = newMetricType === "check" ? 1 : newTarget;
      const unit = newMetricType === "time" ? "daqiqa" : newMetricType === "count" ? (newUnit || "ta") : "";

      await onAdd({
        name: newName.trim(),
        emoji: newEmoji,
        type: newType,
        target_value: targetValue,
        unit
      });
      onClose();
    } catch (e: any) {
      setError(e?.message || t('groups_err_generic'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-contain touch-none"
          style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}
          onClick={onClose}>
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[85vh] overflow-y-auto overscroll-contain touch-pan-y"
            style={{
              background: "#161B22",
              border: `1px solid rgba(255,255,255,0.1)`,
              paddingBottom: "env(safe-area-inset-bottom)"
            }}
            onClick={(e) => e.stopPropagation()}>
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>
                  {initialData ? t('groups_edit_habit') : t('groups_add_habit')}
                </h3>
                <button onClick={onClose} data-modal-close-trigger className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                  <X size={18} className="text-slate-400" />
                </button>
              </div>

              {/* Turi */}
              <div>
                <p className="text-xs font-medium mb-2" style={{ color: "var(--muted-foreground)" }}>{t('groups_habit_type')}</p>
                <div className="grid grid-cols-2 gap-2">
                  {([["positive", t('positive'), "#4ADE80"], ["negative", t('negative'), "#F87171"]] as const).map(([val, label, color]) => (
                    <button key={val} type="button" onClick={() => setNewType(val)}
                      className="py-2 rounded-xl text-xs font-semibold"
                      style={{
                        background: newType === val ? `${color}18` : ("rgba(255,255,255,0.04)"),
                        border: `1px solid ${newType === val ? `${color}50` : ("rgba(255,255,255,0.08)")}`,
                        color: newType === val ? color : "var(--muted-foreground)",
                      }}>{label}</button>
                  ))}
                </div>
              </div>

              {/* Dribbble-style Icon Picker */}
              <div>
                <p className="text-xs font-medium mb-2" style={{ color: "var(--muted-foreground)" }}>{t('groups_emoji')}</p>
                <HabitIconPicker value={newEmoji} onPick={icon.pick} />
              </div>

              {/* Nomi */}
              <div>
                <p className="text-xs font-medium mb-1.5" style={{ color: "var(--muted-foreground)" }}>{t('groups_habit_name')}</p>
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none">
                    <HabitIconBadge value={newEmoji} />
                  </span>
                  <input
                    className="w-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl pl-12 pr-4 py-2.5 outline-none focus:border-emerald-500 text-slate-900 dark:text-white"
                    placeholder={t('groups_habit_name_ph')}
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

              {/* O'lchov */}
              <div>
                <p className="text-xs font-medium mb-2" style={{ color: "var(--muted-foreground)" }}>{t('groups_measure')}</p>
                <div className="grid grid-cols-3 gap-2">
                  {([["check", t('groups_yes_no')], ["count", t('groups_count')], ["time", t('groups_time_m')]] as const).map(([val, label]) => (
                    <button key={val} type="button" onClick={() => setNewMetricType(val)}
                      className="py-2 rounded-xl text-xs font-semibold"
                      style={{
                        background: newMetricType === val ? ("rgba(255,255,255,0.12)") : ("rgba(255,255,255,0.04)"),
                        border: `1px solid ${newMetricType === val ? ("rgba(255,255,255,0.2)") : ("rgba(255,255,255,0.06)")}`,
                        color: newMetricType === val ? "var(--foreground)" : "var(--muted-foreground)",
                      }}>{label}</button>
                  ))}
                </div>
              </div>

              {/* Maqsad */}
              {newMetricType !== "check" && (
                <div className="flex gap-2">
                  <div className="flex-1">
                    <p className="text-xs font-medium mb-1.5" style={{ color: "var(--muted-foreground)" }}>
                      {newMetricType === "time" ? t('groups_how_many_min') : t('groups_how_many')}
                    </p>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setNewTarget(v => Math.max(1, v - 1))} className="p-2 rounded-lg bg-slate-100 dark:bg-white/5"><ChevronDown size={14}/></button>
                      <input
                        type="number"
                        className="flex-1 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-2 py-2 text-center font-bold"
                        value={newTarget}
                        onChange={(e) => setNewTarget(parseInt(e.target.value) || 1)}
                      />
                      <button type="button" onClick={() => setNewTarget(v => v + 1)} className="p-2 rounded-lg bg-slate-100 dark:bg-white/5"><ChevronUp size={14}/></button>
                    </div>
                  </div>
                  {newMetricType === "count" && (
                    <div className="flex-1">
                      <p className="text-xs font-medium mb-1.5" style={{ color: "var(--muted-foreground)" }}>{t('groups_unit')}</p>
                      <input
                        className="w-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-2 text-center"
                        placeholder={t('groups_unit_ph')}
                        value={newUnit}
                        onChange={(e) => setNewUnit(e.target.value)} maxLength={10}
                      />
                    </div>
                  )}
                </div>
              )}

              {error && <p className="text-xs text-rose-500"><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}

              <div className="flex gap-2 pt-1">
                <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                  style={{ background: "rgba(255,255,255,0.06)", color: "var(--muted-foreground)" }}>
                  {t('cancel_short')}
                </button>
                <button type="button" onClick={handleAdd} disabled={saving || !newName.trim()}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold"
                  style={{ background: "var(--neon-green)", color: "#0E1117", opacity: (saving || !newName.trim()) ? 0.5 : 1 }}>
                  {saving ? <Loader2 size={15} className="animate-spin" /> : (initialData ? <Check size={15} /> : <Plus size={15} />)}
                  {initialData ? t('save') : t('add')}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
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

function Plus(props: any) {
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
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </svg>
  );
}
