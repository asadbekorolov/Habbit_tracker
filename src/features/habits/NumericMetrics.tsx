// Kunlik raqamli ko'rsatkichlar (tabiatda / do'stlar bilan o'tkazilgan vaqt) —
// health_logs ga yoziladi. Kundalikdagi kun oynasida ishlatiladi.
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { SlidersHorizontal, Loader2, Save, RotateCw } from "lucide-react";
import { friendlyError } from "../../utils/friendlyError";
import { getHealthLog, upsertHabitMetric, type HabitMetricKey } from "../../services/db";
import type { Profile } from "../../services/supabase";
import { useLang } from "../../store/LangContext";

export function NumericMetrics({ inputStyle, profile, logDate, locked }: { inputStyle: React.CSSProperties; profile: Profile; logDate: string; locked: boolean;
}) {
  const { t } = useLang();
  const [natureTime, setNatureTime] = useState(0);
  const [savedNature, setSavedNature] = useState(0);
  const [savingNature, setSavingNature] = useState(false);
  const [socialTime, setSocialTime] = useState(0);
  const [savedSocial, setSavedSocial] = useState(0);
  const [savingSocial, setSavingSocial] = useState(false);
  const [loading, setLoading] = useState(true);
  // Yuklanmasa 0 ko'rsatib, saqlashda serverdagi qiymatni bosib ketmasin
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    getHealthLog(profile.id, logDate).then((log) => {
      if (cancelled) return;
      const n = log?.nature_time_minutes ?? 0;
      const s = log?.social_time_minutes ?? 0;
      setNatureTime(n); setSavedNature(n);
      setSocialTime(s); setSavedSocial(s);
    }).catch(() => { if (!cancelled) setLoadFailed(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [profile.id, logDate, reloadKey]);

  // Avtomatik saqlash: slayder to'xtagach 1 s dan keyin; oyna yopilsa —
  // saqlanmagan qiymat darhol yuboriladi (avval yopishda yo'qolardi)
  const pendingRef = useRef<{ key: HabitMetricKey; value: number; date: string }[]>([]);
  const timerRef = useRef<number | undefined>(undefined);
  const flushRef = useRef<() => void>(() => {});
  flushRef.current = () => {
    window.clearTimeout(timerRef.current);
    const items = pendingRef.current;
    pendingRef.current = [];
    for (const it of items) {
      // Sana — o'zgartirilgan paytdagi (kun almashganda eski kunga yoziladi)
      if (it.key === 'nature_time_minutes') void saveMetric(it.key, it.value, setSavingNature, setSavedNature, true, it.date);
      else void saveMetric(it.key, it.value, setSavingSocial, setSavedSocial, true, it.date);
    }
  };
  useEffect(() => () => flushRef.current(), [profile.id, logDate]);

  function changeMetric(key: HabitMetricKey, value: number) {
    if (key === 'nature_time_minutes') setNatureTime(value); else setSocialTime(value);
    pendingRef.current = [...pendingRef.current.filter((p) => p.key !== key), { key, value, date: logDate }];
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => flushRef.current(), 1000);
  }

  async function saveMetric(key: HabitMetricKey, value: number, setSaving: (v: boolean) => void, setSaved: (v: number) => void, silent = false, date = logDate) {
    pendingRef.current = pendingRef.current.filter((p) => p.key !== key);
    setSaving(true);
    try {
      await upsertHabitMetric(profile.id, key, date, value);
      if (date === logDate) setSaved(value);
      if (!silent) toast.success(t('log_metrics_saved'));
    } catch (e) {
      // Saqlanmadi — qiymat "o'zgargan" bo'lib qoladi, saqlash tugmasi faol.
      // Kun yopilgan bo'lsa — o'sha sabab ko'rsatiladi.
      toast.error(friendlyError(e, t('log_metrics_save_error')));
    } finally {
      setSaving(false);
    }
  }

  const disabled = locked || loading || loadFailed;

  return (
    <div className="card-surface p-6">
      <div className="flex items-center gap-2 mb-6">
        <SlidersHorizontal className="w-5 h-5 text-emerald-400" />
        <h3 className="text-sm font-black uppercase tracking-widest text-white">{t('log_metrics')}</h3>
        {loadFailed && (
          <button type="button" onClick={() => setReloadKey((k) => k + 1)}
            className="ml-auto min-h-[40px] inline-flex items-center gap-1.5 text-[12px] font-semibold"
            style={{ color: "var(--color-emerald-400)" }}>
            <RotateCw size={13} /> {t('groups_load_failed_retry')}
          </button>
        )}
      </div>
      <div className="space-y-10">
        <MetricSlider
          label={t('log_nature_time')} value={natureTime} onChange={(v) => changeMetric('nature_time_minutes', v)}
          max={120} target={60} color="var(--brand)" unit={t('minutes')} step={5}
          dirty={natureTime !== savedNature} saving={savingNature} disabled={disabled}
          onSave={() => saveMetric('nature_time_minutes', natureTime, setSavingNature, setSavedNature)}
        />
        <MetricSlider
          label={t('log_social_time')} value={socialTime} onChange={(v) => changeMetric('social_time_minutes', v)}
          max={180} target={60} color="#C084FC" unit={t('minutes')} step={5}
          dirty={socialTime !== savedSocial} saving={savingSocial} disabled={disabled}
          onSave={() => saveMetric('social_time_minutes', socialTime, setSavingSocial, setSavedSocial)}
        />
      </div>
    </div>
  );
}

interface MetricSliderProps {
  label: string; value: number; onChange: (v: number) => void;
  max: number; target: number; color: string; unit: string;
  step?: number; dirty: boolean; saving: boolean; disabled: boolean; onSave: () => void;
}

function MetricSlider({ label, value, onChange, max, target, color, unit, step = 1, dirty, saving, disabled, onSave }: MetricSliderProps) {
  const { t } = useLang();
  const canSave = dirty && !saving && !disabled;

  return (
    <div style={{ opacity: disabled ? 0.6 : 1 }} className="flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <span className="font-bold text-white text-sm">{label}</span>
        <div className="flex items-center gap-3">
           <span className="text-xs text-emerald-400 font-black"><span className="font-mono">{value} / {target}</span> {unit}</span>
           <button type="button" onClick={onSave} disabled={!canSave} aria-label={`${label}: ${t('save')}`} className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-emerald-400 disabled:opacity-30">
             {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
           </button>
        </div>
      </div>
      <input
        type="range" min={0} max={Math.max(max, value)} step={step} value={value} disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-white/10"
        style={{ accentColor: color }}
      />
    </div>
  );
}
