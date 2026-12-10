import React, { useEffect, useState } from 'react';
import {
  WandSparkles, Loader2,
  ChevronDown, ChevronUp,
  AlertTriangle, Check, Plus, ShieldCheck, Users, Zap, Camera, LayoutTemplate,
  CircleOff, Timer, Footprints, BedDouble, Mic
} from 'lucide-react';
import { useLang } from '../store/LangContext';
import { Sheet, sheetBtn } from './Sheet';
import { HabitIconPicker, HabitIconBadge, useAutoHabitIcon } from './HabitIconPicker';
import { WeekdayPicker } from './WeekdayPicker';
import { normalizeDays } from '../utils/weekdays';
import { normalizeApprovalMode, type ApprovalMode } from '../utils/groupSchedule';
import { SCHOOL_TEMPLATES, type HabitTemplate } from '../utils/groupKind';
import { HabitIcon } from './HabitIcon';
import { normalizeAutoCheck, validAutoCheck, autoCheckForm, AUTO_CHECK_LIMITS, type AutoCheck } from '../utils/autoVerify';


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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [newName, setNewName] = useState(initialData?.name || "");
  const icon = useAutoHabitIcon(initialData?.emoji);
  const newEmoji = icon.emoji;
  const [newType, setNewType] = useState<"positive" | "negative">(initialData?.type || "positive");
  const [newMetricType, setNewMetricType] = useState<"check" | "count" | "time">(
    initialData?.unit === "daqiqa" ? "time" : (initialData?.target_value > 1 || initialData?.unit ? "count" : "check")
  );
  // Matn sifatida saqlanadi — maydonni tozalab, yangi son yozish mumkin
  const [newTarget, setNewTarget] = useState<string>(String(initialData?.target_value || 1));
  const parsedTarget = parseInt(newTarget, 10);
  const targetValid = newMetricType === "check" || (Number.isFinite(parsedTarget) && parsedTarget >= 1);
  const stepTarget = (d: number) => setNewTarget((v) => String(Math.max(1, (parseInt(v, 10) || (d > 0 ? 0 : 2)) + d)));
  const [newUnit, setNewUnit] = useState(initialData?.unit || "");
  // Ishonch (068): tasdiqlash usuli, rasm talabi, hafta kunlari
  const [approvalMode, setApprovalMode] = useState<ApprovalMode>(normalizeApprovalMode(initialData?.approval_mode));
  const [requirePhoto, setRequirePhoto] = useState<boolean>(!!initialData?.require_photo);
  const [requireVoice, setRequireVoice] = useState<boolean>(!!initialData?.require_voice);
  const [days, setDays] = useState<number[]>(normalizeDays(initialData?.days_of_week));
  // Avtomatik tekshiruv (071): taymer — "vaqt" o'lchovi, qadam/uyqu — "son"
  const [autoCheck, setAutoCheck] = useState<AutoCheck>(normalizeAutoCheck(initialData?.auto_check));
  const pickAutoCheck = (c: AutoCheck) => {
    setAutoCheck(c);
    setError("");
    if (c === "none") return;
    const f = autoCheckForm(c, parsedTarget || 0);
    setNewType("positive");
    setNewMetricType(f.metric);
    setNewTarget(String(f.target));
    if (f.metric === "count") setNewUnit(f.unit);
  };
  const pickMetric = (m: "check" | "count" | "time") => {
    setNewMetricType(m);
    if ((autoCheck === "timer" && m !== "time") || ((autoCheck === "steps" || autoCheck === "sleep") && m !== "count")) setAutoCheck("none");
  };
  const pickType = (v: "positive" | "negative") => {
    setNewType(v);
    if (v === "negative") setAutoCheck("none");
  };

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
    setNewTarget(String(initialData?.target_value || 1));
    setNewUnit(initialData?.unit || "");
    setApprovalMode(normalizeApprovalMode(initialData?.approval_mode));
    setRequirePhoto(!!initialData?.require_photo);
    setRequireVoice(!!initialData?.require_voice);
    setDays(normalizeDays(initialData?.days_of_week));
    setAutoCheck(normalizeAutoCheck(initialData?.auto_check));
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialData?.id]);

  // Tayyor shablon (E6) — formani to'ldiradi, keyin o'zgartirish mumkin
  const applyTemplate = (tpl: HabitTemplate) => {
    setNewName(t(`groups_tpl_${tpl.key}` as any));
    icon.pick(tpl.icon);
    setNewType(tpl.type);
    setNewMetricType(tpl.unit === "daqiqa" ? "time" : tpl.target > 1 || tpl.unit ? "count" : "check");
    setNewTarget(String(tpl.target));
    setNewUnit(tpl.unit === "daqiqa" ? "" : tpl.unit);
    setDays(normalizeDays(tpl.days));
    setAutoCheck("none");
    setError("");
  };

  const handleAdd = async () => {
    if (!newName.trim()) return;
    if (!targetValid) { setError(t('groups_target_invalid')); return; }
    setSaving(true);
    setError("");
    try {
      const targetValue = newMetricType === "check" ? 1 : parsedTarget;
      const unit = newMetricType === "time" ? "daqiqa" : newMetricType === "count" ? (newUnit || "ta") : "";
      if (autoCheck !== "none" && !validAutoCheck(autoCheck, newType, targetValue)) {
        const [lo, hi] = AUTO_CHECK_LIMITS[autoCheck];
        setError(newType !== "positive" ? t('groups_auto_positive_only')
          : t('groups_auto_err_range').replace('{min}', String(lo)).replace('{max}', String(hi)));
        setSaving(false);
        return;
      }

      await onAdd({
        name: newName.trim(),
        emoji: newEmoji,
        type: newType,
        target_value: targetValue,
        unit,
        approval_mode: approvalMode,
        require_photo: requirePhoto,
        require_voice: requireVoice,
        days_of_week: days,
        auto_check: autoCheck,
      });
      onClose();
    } catch (e: any) {
      setError(e?.message || t('groups_err_generic'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      size="sm"
      title={initialData ? t('groups_edit_habit') : t('groups_add_habit')}
      bodyClassName="px-5 pb-5 space-y-4"
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={`${sheetBtn.secondary} flex-1`}>
            {t('cancel_short')}
          </button>
          <button type="button" onClick={handleAdd} disabled={saving || !newName.trim() || !targetValid} className={`${sheetBtn.primary} flex-1`}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : (initialData ? <Check size={15} /> : <Plus size={15} />)}
            {initialData ? t('save') : t('add')}
          </button>
        </div>
      }
    >
              {/* Tayyor shablonlar — faqat yangi odatda */}
              {!initialData && (
                <div>
                  <p className="text-xs font-medium mb-2 flex items-center gap-1.5" style={{ color: "var(--muted-foreground)" }}>
                    <LayoutTemplate size={12} /> {t('groups_templates')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SCHOOL_TEMPLATES.map((tpl) => (
                      <button key={tpl.key} type="button" onClick={() => applyTemplate(tpl)}
                        className="h-9 px-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 bg-white/[0.05] border border-white/[0.08]"
                        style={{ color: "var(--foreground)" }}>
                        <HabitIcon emoji={tpl.icon} size={13} noWrapper /> {t(`groups_tpl_${tpl.key}` as any)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Turi */}
              <div>
                <p className="text-xs font-medium mb-2" style={{ color: "var(--muted-foreground)" }}>{t('groups_habit_type')}</p>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ["positive", t('positive'), "bg-emerald-400/10 border-emerald-400/30 text-emerald-400"],
                    ["negative", t('negative'), "bg-rose-400/10 border-rose-400/30 text-rose-400"],
                  ] as const).map(([val, label, activeCls]) => (
                    <button key={val} type="button" onClick={() => pickType(val)}
                      className={`min-h-10 py-2 rounded-xl text-xs font-semibold border ${
                        newType === val ? activeCls : "bg-white/[0.04] border-white/[0.08] text-[var(--muted-foreground)]"
                      }`}>{label}</button>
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
                    <button key={val} type="button" onClick={() => pickMetric(val)}
                      className="min-h-10 py-2 rounded-xl text-xs font-semibold"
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
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium mb-1.5" style={{ color: "var(--muted-foreground)" }}>
                      {newMetricType === "time" ? t('groups_how_many_min') : t('groups_how_many')}
                    </p>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => stepTarget(-1)} aria-label={t('tp_down')} className="w-10 h-10 shrink-0 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-white/5"><ChevronDown size={14}/></button>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="flex-1 min-w-0 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-2 py-2 text-center font-mono font-bold"
                        value={newTarget}
                        placeholder="1"
                        onChange={(e) => { setNewTarget(e.target.value.replace(/\D/g, "").slice(0, 5)); setError(""); }}
                      />
                      <button type="button" onClick={() => stepTarget(1)} aria-label={t('tp_up')} className="w-10 h-10 shrink-0 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-white/5"><ChevronUp size={14}/></button>
                    </div>
                  </div>
                  {newMetricType === "count" && (
                    <div className="flex-1 min-w-0">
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

              {/* Avtomatik tekshiruv — taymer / Health Connect */}
              {newType === "positive" && (
                <div>
                  <p className="text-xs font-medium mb-2" style={{ color: "var(--muted-foreground)" }}>{t('groups_auto_check')}</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([
                      ["none", CircleOff, t('groups_auto_none')],
                      ["timer", Timer, t('groups_auto_timer')],
                      ["steps", Footprints, t('groups_auto_steps')],
                      ["sleep", BedDouble, t('groups_auto_sleep')],
                    ] as const).map(([val, Icon, label]) => {
                      const active = autoCheck === val;
                      return (
                        <button key={val} type="button" role="radio" aria-checked={active} onClick={() => pickAutoCheck(val)}
                          className={`min-h-14 py-2 px-1 rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-1 border ${
                            active ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-400" : "bg-white/[0.04] border-white/[0.06] text-[var(--muted-foreground)]"}`}>
                          <Icon size={15} /> <span className="truncate max-w-full">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] mt-1.5" style={{ color: "var(--muted-foreground)" }}>
                    {t(`groups_auto_${autoCheck}_desc` as any)}
                  </p>
                </div>
              )}

              {/* Hafta kunlari */}
              <WeekdayPicker value={days} onChange={setDays} />

              {/* Kim tasdiqlaydi */}
              <div>
                <p className="text-xs font-medium mb-2" style={{ color: "var(--muted-foreground)" }}>{t('groups_approval_mode')}</p>
                <div className="flex flex-col gap-1.5">
                  {([
                    ["admin", ShieldCheck, t('groups_mode_admin'), t('groups_mode_admin_desc')],
                    ["peer", Users, t('groups_mode_peer'), t('groups_mode_peer_desc')],
                    ["auto", Zap, t('groups_mode_auto'), t('groups_mode_auto_desc')],
                  ] as const).map(([mode, Icon, label, desc]) => {
                    const active = approvalMode === mode;
                    return (
                      <button key={mode} type="button" role="radio" aria-checked={active} onClick={() => setApprovalMode(mode)}
                        className={`w-full flex items-start gap-2.5 p-2.5 rounded-xl text-left border ${
                          active ? "bg-emerald-400/10 border-emerald-400/30" : "bg-white/[0.04] border-white/[0.06]"}`}>
                        <Icon size={16} className={`shrink-0 mt-0.5 ${active ? "text-emerald-400" : ""}`} style={active ? undefined : { color: "var(--muted-foreground)" }} />
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs font-semibold" style={{ color: "var(--foreground)" }}>{label}</span>
                          <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{desc}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Rasm talabi */}
              <button type="button" role="switch" aria-checked={requirePhoto} onClick={() => setRequirePhoto(!requirePhoto)}
                className="w-full flex items-center gap-2.5 p-3 rounded-xl text-left bg-white/[0.04] border border-white/[0.06]">
                <Camera size={16} className={requirePhoto ? "text-emerald-400 shrink-0" : "shrink-0"} style={requirePhoto ? undefined : { color: "var(--muted-foreground)" }} />
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-semibold" style={{ color: "var(--foreground)" }}>{t('groups_require_photo')}</span>
                  <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{t('groups_require_photo_desc')}</span>
                </span>
                <span className={`w-10 h-6 rounded-full p-0.5 shrink-0 transition-colors ${requirePhoto ? "bg-emerald-400" : "bg-white/15"}`}>
                  <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${requirePhoto ? "translate-x-4" : ""}`} />
                </span>
              </button>

              {/* Ovozli isbot talabi (074) — qiroat, til mashqi */}
              <button type="button" role="switch" aria-checked={requireVoice} onClick={() => setRequireVoice(!requireVoice)}
                className="w-full flex items-center gap-2.5 p-3 rounded-xl text-left bg-white/[0.04] border border-white/[0.06]">
                <Mic size={16} className={requireVoice ? "text-emerald-400 shrink-0" : "shrink-0"} style={requireVoice ? undefined : { color: "var(--muted-foreground)" }} />
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-semibold" style={{ color: "var(--foreground)" }}>{t('groups_require_voice')}</span>
                  <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{t('groups_require_voice_desc')}</span>
                </span>
                <span className={`w-10 h-6 rounded-full p-0.5 shrink-0 transition-colors ${requireVoice ? "bg-emerald-400" : "bg-white/15"}`}>
                  <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${requireVoice ? "translate-x-4" : ""}`} />
                </span>
              </button>

              {error && <p className="text-xs text-rose-500"><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
    </Sheet>
  );
};
