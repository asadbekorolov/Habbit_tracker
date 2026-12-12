import { useState, useEffect, useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../../hooks/queries";
import { toast } from "sonner";
import { Save, Smile, Lock, Laugh, Meh, Frown, Angry, Check, Loader2, CloudOff, RotateCw } from "lucide-react";
import { getDailyNote, upsertDailyNote, getHealthLog } from "../../services/db";
import type { Profile } from "../../services/supabase";
import { tashkentTodayAnchor, toDateStr } from "../../utils/date";
import { useLang } from "../../store/LangContext";
import { MONTHS_FULL, DAYS_SHORT, DAYS_FULL } from "../../utils/i18n";
import { HabitIcon } from "../../components/HabitIcon";
import { AutoMetricsCard } from "./AutoMetricsCard";

interface DailyNotesProps {
  profile: Profile;
  /** Tanlangan kun — Kundalikdagi yagona hafta navigatoridan (WeekNavigator) */
  date: string;
}

const unsyncedKey = (uid: string, date: string) => `daily_note_unsynced_${uid}_${date}`;

export function DailyNotes({ profile, date }: DailyNotesProps) {
  const { t, lang } = useLang();
  const queryClient = useQueryClient();
  const MOODS = [
    { value: 5, icon: Laugh, label: t('notes_mood_excellent'), color: 'var(--color-emerald-500)', glow: 'rgb(var(--brand-light-rgb) / 0.3)' },
    { value: 4, icon: Smile, label: t('notes_mood_good'),      color: '#22D3EE', glow: 'rgba(34,211,238,0.3)' },
    { value: 3, icon: Meh,   label: t('notes_mood_normal'),    color: '#FBBF24', glow: 'rgba(245,158,11,0.3)' },
    { value: 2, icon: Frown, label: t('notes_mood_bad'),       color: '#FB923C', glow: 'rgba(249,115,22,0.3)' },
    { value: 1, icon: Angry, label: t('notes_mood_terrible'),  color: '#F43F5E', glow: 'rgba(244,63,94,0.3)' },
  ];
  const now = tashkentTodayAnchor();
  const todayStr = toDateStr(now);

  const selectedDate = date;
  const [content, setContent] = useState("");
  const [mood, setMood] = useState<number | undefined>(undefined);
  const [sleepHours, setSleepHours] = useState<number | undefined>(undefined);
  const [screenHours, setScreenHours] = useState<number | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  // Eslatma yuklanmadi — tahrir yopiq (bo'sh matn serverdagisini bosib ketmasin)
  const [loadFailed, setLoadFailed] = useState(false);

  const parsedDate = new Date(selectedDate + "T00:00:00");
  const dayOfWeek = parsedDate.getDay();
  const dayNum = parsedDate.getDate();
  const monthName = MONTHS_FULL[lang][parsedDate.getMonth()];
  const yearNum = parsedDate.getFullYear();

  const loadSeq = useRef(0);
  const loadNote = useCallback(async () => {
    // Kunlar tez almashtirilganda kech kelgan javob tanlangan kun ustiga
    // boshqa kun matnini qo'ymasin (keyingi bosish uni shu kunga saqlab yuborardi)
    const seq = ++loadSeq.current;
    setLoading(true);
    setSaved(false);
    // Ikkalasi mustaqil so'rov — biri (masalan health_logs) vaqtincha
    // muvaffaqiyatsiz bo'lsa ham, ikkinchisi (daily_notes)dan muvaffaqiyatli
    // yuklangan ma'lumot bekor qilinmasligi kerak (avval Promise.all bittasi
    // rad etilsa ikkalasini ham bo'sh qilib qo'yardi).
    const [noteResult, healthResult] = await Promise.allSettled([
      getDailyNote(profile.id, selectedDate),
      getHealthLog(profile.id, selectedDate),
    ]);
    if (seq !== loadSeq.current) return;
    const note = noteResult.status === "fulfilled" ? noteResult.value : null;
    const health = healthResult.status === "fulfilled" ? healthResult.value : null;
    // Serverga yetib bormagan (oflayn) nusxa — u ustun va qayta yuboriladi
    let unsynced: { content: string; mood: number | undefined } | null = null;
    try {
      const raw = localStorage.getItem(unsyncedKey(profile.id, selectedDate));
      if (raw) unsynced = JSON.parse(raw);
    } catch { /* buzilgan nusxa */ }
    const failed = noteResult.status === "rejected" && !unsynced;
    setLoadFailed(failed);
    setContent(unsynced?.content ?? note?.content ?? "");
    setMood(unsynced ? unsynced.mood : note?.mood ?? undefined);
    if (unsynced) void persistRef.current?.({ ...unsynced, date: selectedDate, uid: profile.id }, { silent: true });
    setSleepHours(health?.sleep_hours ?? undefined);
    setScreenHours(health?.screen_time_hours ?? undefined);
    setLoading(false);
  }, [profile.id, selectedDate]);

  useEffect(() => {
    loadNote();
  }, [loadNote]);

  // ─── Avtomatik saqlash ───────────────────────────────────────────────
  // Kayfiyat bosilishi bilan, eslatma esa yozish to'xtagach saqlanadi;
  // kun almashsa yoki sahifa yopilsa — saqlanmagan o'zgarish yuboriladi.
  // Har saqlash o'z sanasi bilan "surat" oladi: kun almashganda eski kun
  // matni yangi kunga yozilib ketmasin.
  type Snapshot = { content: string; mood: number | undefined; date: string; uid: string };
  const pending = useRef<Snapshot | null>(null);
  const debounce = useRef<number | undefined>(undefined);
  const savedTimer = useRef<number | undefined>(undefined);
  const [autoStatus, setAutoStatus] = useState<"idle" | "saving" | "saved" | "offline">("idle");

  const persist = useCallback(async (snap: Snapshot, opts: { silent: boolean }) => {
    window.clearTimeout(debounce.current);
    pending.current = null;
    if (opts.silent) setAutoStatus("saving"); else setSaving(true);

    // 1. Mahalliy nusxa (offline bo'lsa ham yo'qolmasin): serverga yetguncha
    // saqlanadi, sahifa qayta ochilganda o'qiladi va qayta yuboriladi
    try {
      localStorage.setItem(unsyncedKey(snap.uid, snap.date), JSON.stringify({ content: snap.content, mood: snap.mood }));
    } catch (e) {
      console.warn("Failed to update local cache", e);
    }

    try {
      // 2. Tarmoq, 5 soniya chegarasi
      await Promise.race([
        upsertDailyNote(snap.uid, snap.date, snap.content, snap.mood ?? null),
        new Promise((_, reject) => setTimeout(() => reject(new Error("NETWORK_TIMEOUT")), 5000)),
      ]);
      try { localStorage.removeItem(unsyncedKey(snap.uid, snap.date)); } catch { /* yo'q */ }
      // Oylik jadval (MonthGrid), Analytics va Salomatlik keshlari yangilansin.
      queryClient.invalidateQueries({ queryKey: ["notes", snap.uid] });
      queryClient.invalidateQueries({ queryKey: queryKeys.health(snap.uid) });
      if (opts.silent) setAutoStatus("saved");
      else toast.success(t("log_metrics_saved"));
    } catch (e: any) {
      console.warn("Daily note save fallback to local:", e?.message);
      if (opts.silent) setAutoStatus("offline");
      else toast.info(t("notes_saved_offline"));
    } finally {
      if (!opts.silent) {
        setSaving(false);
        setSaved(true);
        window.setTimeout(() => setSaved(false), 2000);
      }
      window.clearTimeout(savedTimer.current);
      savedTimer.current = window.setTimeout(() => setAutoStatus("idle"), 2500);
    }
  }, [queryClient, t]);
  const persistRef = useRef<typeof persist | null>(null);
  persistRef.current = persist;

  // Kun almashsa yoki sahifa yopilsa — saqlanmagan eslatmani (o'z sanasi bilan) yuboramiz
  useEffect(() => {
    return () => {
      window.clearTimeout(debounce.current);
      const snap = pending.current;
      if (snap) void persist(snap, { silent: true });
    };
  }, [selectedDate, persist]);
  useEffect(() => () => window.clearTimeout(savedTimer.current), []);

  const snapshot = (over: Partial<Snapshot> = {}): Snapshot =>
    ({ content, mood, date: selectedDate, uid: profile.id, ...over });

  function handleSave() {
    if (isReadOnly || loading) return;
    void persist(snapshot(), { silent: false });
  }

  function selectMood(value: number) {
    if (isReadOnly || loading) return;
    const next = mood === value ? undefined : value;
    setMood(next);
    void persist(snapshot({ mood: next }), { silent: true });
  }

  function changeContent(value: string) {
    setContent(value);
    pending.current = snapshot({ content: value });
    window.clearTimeout(debounce.current);
    debounce.current = window.setTimeout(() => {
      if (pending.current) void persist(pending.current, { silent: true });
    }, 1200);
  }

  const isToday = selectedDate === todayStr;
  const isFuture = selectedDate > todayStr;
  // Faqat bugungi kun tahrirlanadi — o'tgan kunlar faqat o'qish uchun,
  // Sarhisob (WeeklyReflection)dagi bilan bir xil naqsh.
  const isReadOnly = !isToday || loadFailed;

  return (
    <div className="flex flex-col gap-4">
      {/* Mood */}
      <div className="card-surface p-5">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-5 text-slate-500">
          {t('notes_metrics')}
        </p>
        <div>
          {/* Mood */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Smile size={14} className="text-slate-400" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">{t('notes_mood_label')}</span>
              {/* Tanlangan kayfiyat nomi — tor ekranda tugmalar ichiga sig'maydi, shu yerda */}
              {(() => {
                const cur = MOODS.find((m) => m.value === mood);
                return cur ? (
                  <span className="text-[11px] font-semibold truncate" style={{ color: cur.color }}>· {cur.label}</span>
                ) : null;
              })()}
              {!isReadOnly && autoStatus !== "idle" && (
                <span
                  aria-live="polite"
                  className={`ml-auto flex items-center gap-1 text-[10px] font-semibold ${autoStatus === "offline" ? "text-amber-400" : "text-emerald-400"}`}
                >
                  {autoStatus === "saving" ? <Loader2 size={11} className="animate-spin" /> : autoStatus === "offline" ? <CloudOff size={11} /> : <Check size={11} />}
                  {autoStatus === "saving" ? t("notes_saving") : autoStatus === "offline" ? t("notes_saved_offline_short") : t("notes_autosaved")}
                </span>
              )}
            </div>
            <div className="grid grid-cols-5 gap-2 w-full">
              {MOODS.map((m) => (
                <button
                  key={m.value}
                  onClick={() => selectMood(m.value)}
                  disabled={isReadOnly || loading}
                  aria-pressed={mood === m.value}
                  aria-label={m.label}
                  title={m.label}
                  className="h-12 flex items-center justify-center rounded-2xl transition-all duration-200 active:scale-95 border"
                  style={{
                    background: mood === m.value
                      ? `color-mix(in srgb, ${m.color} 20%, transparent)`
                      : "rgba(255,255,255,0.03)",
                    borderColor: mood === m.value
                      ? `color-mix(in srgb, ${m.color} 40%, transparent)`
                      : "rgba(255,255,255,0.05)",
                    boxShadow: mood === m.value ? `0 0 15px ${m.glow}` : "none",
                    opacity: isReadOnly && mood !== m.value ? 0.5 : 1,
                    cursor: isReadOnly ? "default" : "pointer",
                  }}
                >
                  <m.icon
                    size={24}
                    strokeWidth={2.25}
                    style={{ color: mood === m.value ? m.color : "rgba(255,255,255,0.35)" }}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Uyqu va ekran vaqti — avtomatik (Health Connect + UsageStats) */}
      {!isFuture && (
        <AutoMetricsCard
          userId={profile.id}
          isToday={isToday}
          storedSleepHours={sleepHours}
          storedScreenHours={screenHours}
        />
      )}

      {/* Notes textarea */}
      <div className="card-surface p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-medium" style={{ color: "var(--muted-foreground)" }}>
            {t('notes_note_label')}
          </p>
          <span className="text-[10px]" style={{ color: "var(--muted-foreground)" }}>
            <span className="font-mono">{content.length}</span> {t('notes_char_count')}
          </span>
        </div>
        <textarea
          value={loading ? "" : content}
          onChange={(e) => changeContent(e.target.value)}
          placeholder={
            loading ? t('notes_loading_ph')
            : isFuture ? t('notes_future_ph')
            : isReadOnly ? t('notes_readonly_empty_ph')
            : t('notes_write_ph')
          }
          disabled={isReadOnly || loading}
          rows={8}
          className="w-full resize-none rounded-xl p-3.5 text-sm outline-none transition-all"
          style={{
            background: "rgba(255,255,255,0.04)",
            border: `1px solid rgba(255,255,255,0.07)`,
            color: "var(--foreground)",
            fontFamily: "'Inter', sans-serif",
            lineHeight: 1.7,
            opacity: isReadOnly ? 0.5 : 1,
          }}
        />
        {loadFailed && !loading && (
          <button
            type="button"
            onClick={() => void loadNote()}
            className="mt-2 min-h-[40px] inline-flex items-center gap-1.5 text-[12px] font-semibold"
            style={{ color: "var(--color-emerald-400)" }}
          >
            <RotateCw size={13} /> {t('groups_load_failed_retry')}
          </button>
        )}
        {isReadOnly && !loadFailed && !isFuture && !loading && (
          <p className="text-[11px] mt-2 flex items-center gap-1.5" style={{ color: "var(--muted-foreground)" }}>
            <Lock size={12} /> {t('notes_readonly_hint')}
          </p>
        )}
      </div>

      {/* Save button — o'tgan kunlarda disabled, faqat bugungi kun tahrirlanadi */}
      {!isFuture && (
        <button
          onClick={handleSave}
          disabled={saving || isReadOnly}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all"
          style={{
            background: isReadOnly
              ? "rgba(255,255,255,0.06)"
              : saved ? "rgb(var(--brand-light-rgb) / 0.15)" : "var(--color-emerald-400)",
            color: isReadOnly ? "var(--muted-foreground)" : saved ? "var(--color-emerald-400)" : "var(--primary-foreground)",
            border: !isReadOnly && saved ? "1px solid rgb(var(--brand-light-rgb) / 0.4)" : "none",
            opacity: saving ? 0.7 : 1,
          }}
        >
          {isReadOnly ? <Lock size={15} /> : <Save size={15} />}
          {isReadOnly ? t('reflect_readonly_locked') : saving ? t('notes_saving') : saved ? t('notes_saved') : t('save')}
        </button>
      )}
    </div>
  );
}
