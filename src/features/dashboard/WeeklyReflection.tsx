import { useState, useEffect, useCallback, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, ChevronDown, Save, Sparkles, TrendingUp, Lock, AlertTriangle, NotebookPen, CheckCircle2, RotateCw } from "lucide-react";
import { getWeeklyReflection, upsertWeeklyReflection } from "../../services/db";
import type { Profile } from "../../services/supabase";
import { tashkentTodayAnchor, getTashkentHour, toDateStr } from "../../utils/date";
import { useLang } from "../../store/LangContext";
import { MONTHS_SHORT, type Lang } from "../../utils/i18n";

interface WeeklyReflectionProps {
  profile: Profile;
}

function getWeekStart(date: Date = tashkentTodayAnchor()): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toDateStr(d);
}

function getWeekEnd(weekStart: string): string {
  const d = new Date(weekStart + "T00:00:00");
  d.setDate(d.getDate() + 6);
  return toDateStr(d);
}

function formatWeekRange(weekStart: string, lang: Lang): string {
  const start = new Date(weekStart + "T00:00:00");
  const end = new Date(weekStart + "T00:00:00");
  end.setDate(end.getDate() + 6);
  return `${start.getDate()} ${MONTHS_SHORT[lang][start.getMonth()]} — ${end.getDate()} ${MONTHS_SHORT[lang][end.getMonth()]} ${end.getFullYear()}`;
}

/**
 * Haftalik sarhisob — ixtiyoriy. Sukut bo'yicha bitta ixcham qatorga
 * yig'ilgan (bosim bo'lmasin): holat yozuvi ko'rinadi, bosilsa ochiladi.
 */
export function WeeklyReflection({ profile }: WeeklyReflectionProps) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [thisWeekWritten, setThisWeekWritten] = useState(false);
  const todayWeekStart = getWeekStart();
  const [weekStart, setWeekStart] = useState(todayWeekStart);
  const [wentWell, setWentWell] = useState("");
  const [improveNext, setImproveNext] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  // Yuklanmadi — tahrir yopiq (bo'sh maydonlar serverdagini bosib ketmasin)
  const [loadFailed, setLoadFailed] = useState(false);
  // Serverdagi (oxirgi yuklangan/saqlangan) matn — o'zgarganini bilish uchun
  const loadedRef = useRef({ wentWell: "", improveNext: "" });

  const isCurrentWeek = weekStart === todayWeekStart;
  const isFutureWeek = weekStart > todayWeekStart;
  // Hafta hali to'liq tugamagan bo'lsa baholash chala ma'lumotga asoslanadi —
  // shuning uchun joriy hafta faqat Shanba 18:00dan keyin yoki Yakshanba
  // kuni tahrirlanadi. O'tgan (va nazariy jihatdan kelajak) haftalar esa
  // har doim faqat ko'rish uchun.
  // Hafta kuni va soat Toshkent vaqti bo'yicha (qurilma vaqt zonasidan qat'i nazar).
  const tkWeekday = tashkentTodayAnchor().getDay();
  const tkHour = getTashkentHour();
  const isWeekendWindow = tkWeekday === 0 || (tkWeekday === 6 && tkHour >= 18);
  const isPastWeek = !isCurrentWeek;
  const isTimeLocked = isCurrentWeek && !isWeekendWindow;
  const isReadOnly = isPastWeek || isTimeLocked || loadFailed;

  const loadReflection = useCallback(async () => {
    setLoading(true);
    setSaved(false);
    setLoadFailed(false);
    try {
      const data = await getWeeklyReflection(profile.id, weekStart);
      loadedRef.current = { wentWell: data?.went_well || "", improveNext: data?.improve_next || "" };
      setWentWell(data?.went_well || "");
      setImproveNext(data?.improve_next || "");
      if (weekStart === todayWeekStart) setThisWeekWritten(!!(data?.went_well?.trim() || data?.improve_next?.trim()));
    } catch {
      setWentWell("");
      setImproveNext("");
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [profile.id, weekStart, todayWeekStart]);

  useEffect(() => { loadReflection(); }, [loadReflection]);

  // Hafta almashganda yozilgan, lekin saqlanmagan matn yo'qolmasin
  function saveIfDirty() {
    if (isReadOnly || loading) return;
    const l = loadedRef.current;
    if (l.wentWell === wentWell && l.improveNext === improveNext) return;
    const ws = weekStart, a = wentWell, b = improveNext;
    upsertWeeklyReflection(profile.id, ws, a, b)
      .then(() => { if (ws === todayWeekStart) setThisWeekWritten(!!(a.trim() || b.trim())); })
      .catch(() => toast.error(t('reflect_autosave_failed')));
  }

  function prevWeek() {
    saveIfDirty();
    const d = new Date(weekStart + "T00:00:00");
    d.setDate(d.getDate() - 7);
    setWeekStart(toDateStr(d));
  }

  function nextWeek() {
    if (isCurrentWeek) return;
    saveIfDirty();
    const d = new Date(weekStart + "T00:00:00");
    d.setDate(d.getDate() + 7);
    const next = toDateStr(d);
    if (next <= todayWeekStart) setWeekStart(next);
  }

  async function handleSave() {
    if (isReadOnly) return;
    setSaving(true);
    setSaveError("");
    try {
      await upsertWeeklyReflection(profile.id, weekStart, wentWell, improveNext);
      loadedRef.current = { wentWell, improveNext };
      setThisWeekWritten(!!(wentWell.trim() || improveNext.trim()));
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e: any) {
      console.warn('reflection save', e?.message);
      setSaveError(t('reflect_save_failed'));
    }
    finally { setSaving(false); }
  }

  const textarea: React.CSSProperties = {
    background: "rgba(255,255,255,0.04)",
    border: `1px solid rgba(255,255,255,0.07)`,
    color: "var(--foreground)",
    borderRadius: 12,
    padding: "12px 14px",
    fontSize: 13,
    outline: "none",
    width: "100%",
    resize: "none",
    lineHeight: 1.7,
    fontFamily: "'Inter', sans-serif",
    opacity: isReadOnly ? 0.5 : 1,
  };

  // Yig'ilgan qatordagi holat — doim joriy hafta haqida
  const status = thisWeekWritten
    ? { text: t("reflect_status_done"), tone: "text-emerald-300", Icon: CheckCircle2 }
    : isWeekendWindow
    ? { text: t("reflect_status_open"), tone: "text-emerald-300", Icon: Sparkles }
    : { text: t("reflect_status_locked"), tone: "text-slate-500", Icon: Lock };
  const StatusIcon = status.Icon;

  function toggle() {
    // Yig'ilganda joriy haftaga qaytamiz — keyingi ochilishda shu hafta
    if (open && weekStart !== todayWeekStart) setWeekStart(todayWeekStart);
    setOpen(!open);
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className={`w-full flex items-center gap-3 px-4 py-3 text-left active:scale-[0.99] transition-all cursor-pointer ${
          isWeekendWindow && !thisWeekWritten ? "rounded-2xl border bg-emerald-500/[0.06] border-emerald-500/25" : "card-surface"
        }`}
      >
        <span className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700/50 flex items-center justify-center shrink-0">
          <NotebookPen size={17} className="text-slate-300" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-white">{t("journal_weekly_section")}</span>
          <span className={`flex items-center gap-1 text-[11px] leading-snug ${status.tone}`}>
            <StatusIcon size={11} className="shrink-0" /> <span>{status.text}</span>
          </span>
        </span>
        <ChevronDown size={18} className={`text-slate-500 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      <AnimatePresence initial={false}>
      {open && (
      <motion.div
        key="body"
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: "auto", opacity: 1 }}
        exit={{ height: 0, opacity: 0 }}
        transition={{ duration: 0.22 }}
        className="overflow-hidden"
      >
      <div className="flex flex-col gap-4">
      {/* Week navigator */}
      <div className="card-surface p-4">
        <div className="flex items-center justify-between">
          <button
            onClick={prevWeek}
            aria-label={t('journal_prev_week')}
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(255,255,255,0.06)" }}
          >
            <ChevronLeft size={16} style={{ color: "var(--foreground)" }} />
          </button>

          <div className="text-center">
            <p className="text-sm font-semibold flex items-center justify-center gap-1.5" style={{ color: "var(--foreground)" }}>
              {isCurrentWeek ? t('reflect_this_week') : t('reflect_last_week')}
              {isReadOnly && <Lock size={11} style={{ color: "var(--muted-foreground)" }} />}
            </p>
            <p className="text-xs mt-0.5 tabular-nums" style={{ color: "var(--muted-foreground)" }}>
              {formatWeekRange(weekStart, lang)}
            </p>
          </div>

          <button
            onClick={nextWeek}
            disabled={isCurrentWeek}
            aria-label={t('journal_next_week')}
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(255,255,255,0.06)", opacity: isCurrentWeek ? 0.3 : 1 }}
          >
            <ChevronRight size={16} style={{ color: "var(--foreground)" }} />
          </button>
        </div>

        {isReadOnly && !loading && (
          <p className="text-[11px] mt-3 pt-3 text-center flex items-center justify-center gap-1.5" style={{ color: "var(--muted-foreground)", borderTop: `1px solid rgba(255,255,255,0.06)` }}>
            <Lock size={12} /> {isPastWeek ? t('reflect_readonly_hint') : t('reflect_time_locked_hint')}
          </p>
        )}
      </div>

      {/* Question 1: Went well */}
      <div className="card-surface p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: "rgb(var(--brand-light-rgb) / 0.15)" }}>
            <Sparkles size={14} style={{ color: "var(--color-emerald-400)" }} />
          </div>
          <div>
            <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>
              {t('reflect_q1_title')}
            </p>
            <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
              {t('reflect_q1_sub')}
            </p>
          </div>
        </div>
        <textarea
          style={textarea}
          rows={5}
          placeholder={
            isFutureWeek
              ? t('reflect_future_week')
              : loading
              ? t('notes_loading_ph')
              : t('reflect_q1_ph')
          }
          value={loading ? "" : wentWell}
          onChange={(e) => setWentWell(e.target.value)}
          disabled={isReadOnly || loading}
          maxLength={1000}
        />
        <p className="text-[10px] text-right mt-1 font-mono" style={{ color: "var(--muted-foreground)" }}>
          {wentWell.length}/1000
        </p>
      </div>

      {/* Question 2: Improve next */}
      <div className="card-surface p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: "rgba(96,165,250,0.15)" }}>
            <TrendingUp size={14} style={{ color: "#60A5FA" }} />
          </div>
          <div>
            <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>
              {t('reflect_q2_title')}
            </p>
            <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
              {t('reflect_q2_sub')}
            </p>
          </div>
        </div>
        <textarea
          style={textarea}
          rows={5}
          placeholder={
            isFutureWeek
              ? t('reflect_future_week')
              : loading
              ? t('notes_loading_ph')
              : t('reflect_q2_ph')
          }
          value={loading ? "" : improveNext}
          onChange={(e) => setImproveNext(e.target.value)}
          disabled={isReadOnly || loading}
          maxLength={1000}
        />
        <p className="text-[10px] text-right mt-1 font-mono" style={{ color: "var(--muted-foreground)" }}>
          {improveNext.length}/1000
        </p>
      </div>

      {/* Save — o'tgan haftalarda disabled, faqat joriy hafta tahrirlanadi */}
      <button
        onClick={handleSave}
        disabled={saving || loading || isReadOnly}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all"
        style={{
          background: isReadOnly
            ? "rgba(255,255,255,0.06)"
            : saved ? ("rgb(var(--brand-light-rgb) / 0.15)") : "var(--color-emerald-400)",
          color: isReadOnly ? "var(--muted-foreground)" : saved ? "var(--color-emerald-400)" : "var(--primary-foreground)",
          border: !isReadOnly && saved ? "1px solid rgb(var(--brand-light-rgb) / 0.4)" : "none",
          opacity: saving ? 0.7 : 1,
        }}
      >
        {isReadOnly ? <Lock size={15} /> : <Save size={15} />}
        {isReadOnly ? (isPastWeek ? t('reflect_readonly_locked') : t('reflect_time_locked_btn')) : saving ? t('notes_saving') : saved ? t('notes_saved') : t('reflect_save_btn')}
      </button>
      {loadFailed && !loading && (
        <button type="button" onClick={() => void loadReflection()}
          className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 text-[12px] font-semibold"
          style={{ color: "var(--color-emerald-400)" }}>
          <RotateCw size={13} /> {t('groups_load_failed_retry')}
        </button>
      )}
      {saveError && (
        <p className="text-xs text-center" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{saveError}</p>
      )}
      </div>
      </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
