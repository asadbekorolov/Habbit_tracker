// G9 — avtomatik tekshiruv: taymer va Health Connect paneli (belgilash
// oynasida), ishonch rejimi oynasi, a'zoning ishonch kartasi va belgilar.
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Timer, HeartPulse, Play, RotateCcw, Check, Loader2, ShieldCheck, Shuffle, CheckCircle2, Circle, XCircle, Info } from "lucide-react";
import type { GroupDetailState } from "../useGroupDetail";
import { Sheet, sheetBtn } from "../../../../components/Sheet";
import {
  normalizeAutoCheck, timerRemainingMs, formatClock, metricReached, metricThreshold, splitMinutes,
  goodNeeded, trustPercent, SPOT_CHECK_PCT, TRUST_MIN_GOOD, TRUST_MIN_PCT, TRUST_COOLDOWN_DAYS, type VerifySource,
} from "../../../../utils/autoVerify";

/** Har `ms` da yangilanadigan joriy vaqt (0 — to'xtagan) */
function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ms) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

const fmtNum = (n: number) => Math.round(n).toLocaleString("en-US").replace(/,/g, " ");

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
      <div className="h-full rounded-full bg-emerald-400 transition-[width] duration-500" style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
    </div>
  );
}

// ─── Belgilash oynasidagi panel ───────────────────────────────

export function AutoVerifyPanel({ s, habit }: { s: GroupDetailState; habit: any }) {
  const check = normalizeAutoCheck(habit?.auto_check);
  if (!habit || check === "none") return null;
  return (
    <div className="mb-4">
      {check === "timer" ? <TimerPanel s={s} habit={habit} /> : <HealthPanel s={s} habit={habit} check={check} />}
      <p className="text-[11px] mt-3 text-center" style={{ color: "var(--muted-foreground)" }}>{s.t("groups_auto_or_manual")}</p>
    </div>
  );
}

function TimerPanel({ s, habit }: { s: GroupDetailState; habit: any }) {
  const { t, timers, timerBusy, startTimer, cancelTimer, submitHabit, submitting } = s;
  const sess = timers[habit.id];
  const target = Math.max(1, habit.target_value || 1);
  const now = useNow(sess ? 1000 : 0);
  const left = sess ? timerRemainingMs(sess.started_at, target, now) : target * 60_000;
  const ready = !!sess && left === 0;
  const busy = timerBusy === habit.id;

  return (
    <div className="rounded-2xl p-3.5 border border-emerald-400/25 bg-emerald-400/[0.05]">
      <div className="flex items-start gap-2.5 mb-3">
        <Timer size={16} className="text-emerald-400 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t("groups_timer_title")}</p>
          <p className="text-[11px] leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{t("groups_timer_hint").replace("{n}", String(target))}</p>
        </div>
      </div>

      <div className="text-center mb-2">
        <p className={`text-4xl font-bold font-mono tabular-nums ${ready ? "text-emerald-400" : ""}`} style={ready ? undefined : { color: "var(--foreground)" }}>
          {formatClock(left)}
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>
          {ready ? t("groups_timer_ready") : sess ? t("groups_timer_left") : " "}
        </p>
      </div>
      {sess && <div className="mb-3"><ProgressBar value={1 - left / (target * 60_000)} /></div>}

      <div className="flex gap-2">
        {sess && (
          <button type="button" onClick={() => cancelTimer(habit.id)} disabled={busy || submitting}
            className="h-11 px-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-white/[0.06] disabled:opacity-60"
            style={{ color: "var(--foreground)" }} aria-label={t("groups_timer_reset")}>
            <RotateCcw size={14} /> {t("groups_timer_reset")}
          </button>
        )}
        {!sess ? (
          <button type="button" onClick={() => startTimer(habit)} disabled={busy}
            className={`${sheetBtn.primary} flex-1`}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} {t("groups_timer_start")}
          </button>
        ) : (
          <button type="button" onClick={() => submitHabit({ timerId: sess.id })} disabled={!ready || submitting || busy}
            className={`${sheetBtn.primary} flex-1`}>
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} {t("groups_timer_finish")}
          </button>
        )}
      </div>
    </div>
  );
}

function HealthPanel({ s, habit, check }: { s: GroupDetailState; habit: any; check: "steps" | "sleep" }) {
  const { t, health, readHealth, submitHabit, submitting } = s;
  const native = Capacitor.isNativePlatform();
  const r = health && health.habitId === habit.id ? health : null;
  const target = habit.target_value || 1;
  const threshold = metricThreshold(check, target) || 1;
  const reached = metricReached(check, target, r?.value);
  const hint = check === "steps"
    ? t("groups_health_steps_hint").replace("{n}", fmtNum(target))
    : t("groups_health_sleep_hint").replace("{n}", String(target));
  const valueText = typeof r?.value === "number"
    ? (check === "steps"
      ? t("groups_health_value_steps").replace("{n}", fmtNum(r.value))
      : (() => { const { h, m } = splitMinutes(r.value!); return t("groups_health_value_sleep").replace("{h}", String(h)).replace("{m}", String(m)); })())
    : null;
  const reasonKey = r?.reason === "unavailable" ? "groups_health_unavailable" : r?.reason === "denied" ? "groups_health_denied"
    : r?.reason === "web" ? "groups_health_web" : r?.reason ? "groups_health_error" : null;

  return (
    <div className="rounded-2xl p-3.5 border border-rose-400/25 bg-rose-400/[0.05]">
      <div className="flex items-start gap-2.5 mb-3">
        <HeartPulse size={16} className="text-rose-400 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t("groups_health_title")}</p>
          <p className="text-[11px] leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{hint}</p>
        </div>
      </div>

      {valueText && (
        <div className="mb-3">
          <p className={`text-sm font-semibold mb-1.5 ${reached ? "text-emerald-400" : ""}`} style={reached ? undefined : { color: "var(--foreground)" }}>{valueText}</p>
          <ProgressBar value={(r?.value || 0) / threshold} />
          {!reached && <p className="text-[11px] mt-1.5" style={{ color: "var(--muted-foreground)" }}>{t("groups_health_short")}</p>}
        </div>
      )}

      {!native ? (
        <p className="text-[11px] flex items-start gap-1.5" style={{ color: "var(--muted-foreground)" }}>
          <Info size={12} className="shrink-0 mt-0.5" /> {t("groups_health_web")}
        </p>
      ) : reached ? (
        <button type="button" onClick={() => submitHabit({ metric: r!.value! })} disabled={submitting}
          className={`${sheetBtn.primary} w-full`}>
          {submitting ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} {t("groups_health_submit")}
        </button>
      ) : (
        <>
          {reasonKey && (
            <p className="text-[11px] mb-2 flex items-start gap-1.5" style={{ color: "var(--coral-red)" }}>
              <Info size={12} className="shrink-0 mt-0.5" /> {t(reasonKey)}
            </p>
          )}
          <button type="button" onClick={() => readHealth(habit)} disabled={!!r?.loading}
            className="w-full h-11 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-white/[0.06] disabled:opacity-60"
            style={{ color: "var(--foreground)" }}>
            {r?.loading ? <Loader2 size={14} className="animate-spin" /> : <HeartPulse size={14} />} {t("groups_health_read")}
          </button>
        </>
      )}
    </div>
  );
}

// ─── Bugungi ro'yxatdagi belgilar ─────────────────────────────

const chipCls = "text-[10px] px-1.5 py-0.5 rounded-md flex items-center gap-1";

/** Odatning tekshiruv turi; taymer ishlayotgan bo'lsa — qolgan vaqt */
export function AutoCheckChip({ s, habit }: { s: GroupDetailState; habit: any }) {
  const check = normalizeAutoCheck(habit.auto_check);
  if (check === "none") return null;
  if (check === "timer") return <TimerChip s={s} habit={habit} />;
  return <span className={`${chipCls} bg-rose-400/10 text-rose-400`}><HeartPulse size={10} /> {s.t("groups_src_health")}</span>;
}

function TimerChip({ s, habit }: { s: GroupDetailState; habit: any }) {
  const sess = s.timers[habit.id];
  const now = useNow(sess ? 1000 : 0);
  const left = sess ? timerRemainingMs(sess.started_at, Math.max(1, habit.target_value || 1), now) : null;
  return (
    <span className={`${chipCls} bg-emerald-400/10 text-emerald-400`}>
      <Timer size={10} /> {left === null ? s.t("groups_auto_timer") : left === 0 ? s.t("groups_timer_ready") : <span className="font-mono">{formatClock(left)}</span>}
    </span>
  );
}

/** Belgilash qanday tekshirilgani */
export function SourceChip({ source, t }: { source: VerifySource | undefined; t: GroupDetailState["t"] }) {
  if (!source) return null;
  const [Icon, key, cls] = source === "timer" ? [Timer, "groups_auto_timer", "bg-emerald-400/10 text-emerald-400"]
    : source === "health" ? [HeartPulse, "groups_src_health", "bg-rose-400/10 text-rose-400"]
    : source === "trust" ? [ShieldCheck, "groups_src_trust", "bg-emerald-400/10 text-emerald-400"]
    : [Shuffle, "groups_src_spot", "bg-amber-400/10 text-amber-400"];
  return <span className={`${chipCls} ${cls} shrink-0`}><Icon size={10} /> {t(key as any)}</span>;
}

// ─── Ishonch ──────────────────────────────────────────────────

/** A'zoga: ishonchli emasmi — qancha qoldi (rejim yoqilgan guruhda) */
export function TrustCard({ s }: { s: GroupDetailState }) {
  const { t, trustAuto, isAdmin, isObserver, trust, profile } = s;
  const row = trust[profile.id];
  if (!trustAuto || isAdmin || isObserver || !row) return null;
  const need = goodNeeded(row.good, row.bad);
  const text = row.trusted ? t("groups_trust_card_yes")
    : need > 0 ? t("groups_trust_card_no").replace("{n}", String(need)) : t("groups_trust_card_wait");
  return (
    <div className="card-surface flex items-start gap-3 p-3.5"
      style={{ border: row.trusted ? "1px solid rgb(var(--brand-light-rgb) / 0.3)" : "1px solid rgba(255,255,255,0.08)" }}>
      <ShieldCheck size={16} className={`shrink-0 mt-0.5 ${row.trusted ? "text-emerald-400" : ""}`} style={row.trusted ? undefined : { color: "var(--muted-foreground)" }} />
      <p className="flex-1 text-xs leading-relaxed" style={{ color: row.trusted ? "var(--foreground)" : "var(--muted-foreground)" }}>{text}</p>
    </div>
  );
}

/** Sardorga: a'zo oynasidagi ishonch bali */
export function TrustRow({ s, userId }: { s: GroupDetailState; userId: string }) {
  const { t, trust } = s;
  const row = trust[userId];
  if (!row) return null;
  const pct = trustPercent(row.good, row.bad);
  return (
    <div className="w-full flex items-start gap-3 p-3 rounded-xl bg-white/5">
      <ShieldCheck size={16} className={`shrink-0 mt-0.5 ${row.trusted ? "text-emerald-400" : ""}`} style={row.trusted ? undefined : { color: "var(--muted-foreground)" }} />
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-2 text-sm font-medium" style={{ color: "var(--foreground)" }}>
          {t("groups_trust_score")}
          {pct !== null && <span className="font-mono">{pct}%</span>}
        </span>
        <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>
          {t("groups_trust_stats").replace("{good}", String(row.good)).replace("{bad}", String(row.bad))}
        </span>
      </span>
      <span className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 ${row.trusted ? "bg-emerald-400/10 text-emerald-400" : "bg-white/[0.06]"}`}
        style={row.trusted ? undefined : { color: "var(--muted-foreground)" }}>
        {row.trusted ? t("groups_trusted") : t("groups_not_trusted")}
      </span>
    </div>
  );
}

export function TrustSheet({ s }: { s: GroupDetailState }) {
  const { t, showTrust, setShowTrust, trustAuto, savingTrust, saveTrustAuto } = s;
  const rules: [typeof ShieldCheck, string][] = [
    [ShieldCheck, t("groups_trust_rule_1").replace("{n}", String(TRUST_MIN_GOOD)).replace("{p}", String(TRUST_MIN_PCT))],
    [XCircle, t("groups_trust_rule_2").replace("{d}", String(TRUST_COOLDOWN_DAYS))],
    [Shuffle, t("groups_trust_rule_3").replace("{p}", String(SPOT_CHECK_PCT))],
  ];
  return (
    <Sheet open={showTrust} onClose={() => setShowTrust(false)} variant="dialog" title={t("groups_trust_mode")}
      description={t("groups_trust_hint")} icon={<ShieldCheck className="w-5 h-5 text-emerald-400" />} tone="neutral">
      <div className="flex flex-col gap-2 mb-3">
        {([
          [true, t("groups_trust_on"), t("groups_trust_on_desc").replace("{p}", String(SPOT_CHECK_PCT))],
          [false, t("groups_trust_off"), t("groups_trust_off_desc")],
        ] as const).map(([on, label, desc]) => {
          const active = trustAuto === on;
          return (
            <button key={String(on)} type="button" role="radio" aria-checked={active} disabled={savingTrust}
              onClick={() => saveTrustAuto(on)}
              className={`w-full flex items-start gap-3 p-3 rounded-xl text-left border disabled:opacity-60 ${
                active ? "bg-emerald-400/10 border-emerald-400/30" : "bg-white/5 border-transparent"}`}>
              {savingTrust && !active ? <Loader2 size={18} className="animate-spin shrink-0 mt-0.5" />
                : active ? <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
                : <Circle size={18} className="shrink-0 mt-0.5" style={{ color: "var(--muted-foreground)" }} />}
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium" style={{ color: "var(--foreground)" }}>{label}</span>
                <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{desc}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2">
        {rules.map(([Icon, text], i) => (
          <p key={i} className="text-[11px] leading-relaxed flex items-start gap-2" style={{ color: "var(--muted-foreground)" }}>
            <Icon size={13} className="shrink-0 mt-0.5" /> {text}
          </p>
        ))}
      </div>
    </Sheet>
  );
}
