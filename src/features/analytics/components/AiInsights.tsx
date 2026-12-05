// Tahlil (Analytics) — AiInsights.
import { Loader2, Brain, Sparkles, RotateCw, Coins, AlertTriangle, TrendingUp, TrendingDown, ListChecks, ShieldAlert } from "lucide-react";
import type { AnalyticsData } from "../useAnalyticsData";
import { useProfile } from "../../../store/UserContext";
import { useCharacterAvatar } from "../../../hooks/useCharacterAvatar";
import { CharacterSprite } from "../../../components/character/CharacterSprite";

export function AiInsights({ s }: { s: AnalyticsData }) {
  const { t, aiCardRef, coachNote, coachGeneratedAt, coachLoading, coachError, PREMIUM_AI_COST, insights, canGenerateCoachNote, handleGenerateCoachNote, handlePremiumAI } = s;

  return (
    <div
      ref={aiCardRef}
      id="ai-tahlil-card-detail"
      className="card-surface overflow-hidden transition-all duration-500"
      style={{
        border: coachLoading ? "1px solid rgba(251,191,36,0.5)" : undefined,
        boxShadow: coachLoading ? "0 0 30px rgba(251,191,36,0.15)" : "none"
      }}
    >
      <div className="flex items-center gap-2.5 px-4 pt-4 pb-3" style={{ borderBottom: `1px solid rgba(255,255,255,0.05)` }}>
        <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: "rgba(167,139,250,0.15)" }}>
          <Brain size={15} style={{ color: "#A78BFA" }} />
        </div>
        <div>
          <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t('analytics_ai')}</p>
          <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t('analytics_ai_sub')}</p>
        </div>
      </div>
      <div className="p-4 space-y-3">
        {/* AI Coach Note — real LLM call, generated on demand and cached in ai_coach_notes */}
        <div
          className={`p-4 rounded-2xl relative transition-all duration-500 ${coachLoading ? 'animate-pulse' : ''}`}
          style={{
            background: "rgba(167,139,250,0.08)",
            border: coachLoading ? "1px solid rgba(251,191,36,0.4)" : "1px solid rgba(167,139,250,0.25)"
          }}
        >
          {coachLoading && (
            <div className="flex flex-col items-center justify-center py-8">
               <Sparkles className="w-8 h-8 text-amber-400 animate-spin mb-4" />
               <p className="text-sm font-bold text-amber-400 uppercase tracking-widest text-center">
                 {t("ai_twin_loading")}
               </p>
            </div>
          )}
          {!coachLoading && coachNote ? (
            <>
              <TwinHeader title={t("ai_twin_title")} sub={t("ai_twin_sub")} warning={s.integrity.state.warning} badge={s.integrity.state.score === null ? null : t("integ_badge").replace("{n}", String(s.integrity.state.score))} />
              <div className="space-y-2.5">
                {coachNote.summary && !coachNote.strengths.length && !coachNote.weaknesses.length && !coachNote.actions.length && (
                  <ReportCard icon={Brain} tone="violet" title={t("ai_report_summary")} items={[coachNote.summary]} />
                )}
                {coachNote.strengths.length > 0 && (
                  <ReportCard icon={TrendingUp} tone="emerald" title={t("ai_report_strengths")} items={coachNote.strengths} />
                )}
                {coachNote.weaknesses.length > 0 && (
                  <ReportCard icon={TrendingDown} tone="rose" title={t("ai_report_weaknesses")} items={coachNote.weaknesses} />
                )}
                {coachNote.actions.length > 0 && (
                  <ReportCard icon={ListChecks} tone="amber" title={t("ai_report_actions")} items={coachNote.actions} numbered />
                )}
              </div>
              <div
                className="flex items-center justify-between gap-2 mt-3 pt-3"
                style={{ borderTop: `1px solid rgba(255,255,255,0.06)` }}
              >
                <span className="text-[10px] min-w-0" style={{ color: "var(--muted-foreground)" }}>
                  <span className="font-mono">{coachGeneratedAt ? new Date(coachGeneratedAt).toLocaleDateString() : ""}</span>
                  <span className="block">{t("ai_report_saved_hint")}</span>
                </span>
                <button
                  type="button"
                  onClick={handleGenerateCoachNote}
                  disabled={coachLoading}
                  className="h-10 -mr-2 px-2 rounded-xl flex items-center gap-1 text-xs font-semibold text-amber-400 shrink-0"
                  style={{ opacity: coachLoading ? 0.6 : 1 }}
                >
                  {coachLoading ? <Loader2 size={12} className="animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />}
                  <span>{t("ai_report_update")}</span>
                  <Coins className="w-3.5 h-3.5 text-amber-400 ml-1" />
                  <span className="font-mono">{PREMIUM_AI_COST}</span>
                </button>
              </div>
            </>
          ) : !coachLoading && (
            <div className="text-center py-2">
              <p className="text-[12px] mb-3" style={{ color: "var(--muted-foreground)" }}>
                {canGenerateCoachNote ? t('ai_coach_intro') : t('ai_coach_not_enough_data')}
              </p>
              <button
                type="button"
                onClick={handlePremiumAI}
                disabled={!canGenerateCoachNote || coachLoading}
                className="inline-flex items-center gap-2 min-h-10 px-4 py-2 rounded-xl text-xs font-semibold"
                style={{
                  background: canGenerateCoachNote ? "#A78BFA" : "rgba(255,255,255,0.06)",
                  color: canGenerateCoachNote ? "#0B0F17" : "var(--muted-foreground)",
                  opacity: coachLoading ? 0.7 : 1,
                }}
              >
                {coachLoading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {coachLoading ? t('ai_coach_generating') : `${t('ai_coach_generate_btn')} · ${PREMIUM_AI_COST}`}
                {!coachLoading && <Coins className="w-3.5 h-3.5 fill-current ml-0.5" />}
              </button>
            </div>
          )}
          {coachError && (
            <p className="text-[11px] text-center mt-2" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{coachError}</p>
          )}
        </div>

        {/* Existing lightweight, instant client-side correlations (mood/sleep/screen) */}
        {insights.length > 0 && (
          <>
            <p className="text-[10px] font-semibold uppercase tracking-wide px-1" style={{ color: "var(--muted-foreground)" }}>
              {t('analytics_ai_patterns_heading')}
            </p>
            {insights.map((ins, i) => (
              <div key={i} className="p-4 rounded-2xl" style={{ background: ins.bg, border: `1px solid ${ins.border}` }}>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${ins.color} 8%, transparent)` }}>
                     <ins.icon size={18} style={{ color: ins.color }} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold mb-1" style={{ color: ins.color }}>{ins.title}</p>
                    <p className="text-[12px] leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{ins.body}</p>
                  </div>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

/** "AI Tahlil" — natija tepasidagi personaj, yuzma-yuz (closeup) kadr. */
/**
 * Halollik indeksi past yoki shubhali belgilar ko'p bo'lsa (warning) — karta
 * qizil/qahrabo nurda: "aks" ogohlantiradi.
 */
function TwinHeader({ title, sub, warning = false, badge = null }: { title: string; sub: string; warning?: boolean; badge?: string | null }) {
  const profile = useProfile();
  const look = useCharacterAvatar({ profile });
  return (
    <div
      className={`relative mb-3 h-44 rounded-2xl overflow-hidden border ${warning ? "border-rose-500/40 bg-rose-950/20" : "border-white/10"}`}
      style={{
        background: warning
          ? "radial-gradient(circle at 50% 45%, rgba(244,63,94,0.28), rgba(245,158,11,0.10) 45%, var(--app-bg) 72%)"
          : "radial-gradient(circle at 50% 45%, rgb(var(--brand-rgb)/0.25), var(--app-bg) 70%)",
        boxShadow: warning ? "inset 0 0 40px rgba(244,63,94,0.18)" : undefined,
      }}
    >
      {warning && badge && (
        <span className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1 px-2.5 py-1 rounded-full border border-rose-500/50 bg-rose-950/80 text-[11px] font-bold tabular-nums text-rose-200">
          <ShieldAlert className="w-3.5 h-3.5" /> {badge}
        </span>
      )}
      <div className="absolute inset-0">
        <CharacterSprite src={look.spriteSrc} imgClassName="object-cover object-top scale-[1.35] origin-top" fallbackClassName="w-16 h-16" />
      </div>
      <div className="absolute inset-x-0 bottom-0 px-3.5 pb-3 pt-10 bg-gradient-to-t from-app via-app/70 to-transparent">
        <h4 className="text-base font-black text-white tracking-tight">{title}</h4>
        <p className="text-[11px] text-slate-300">{sub}</p>
      </div>
    </div>
  );
}

const TONES = {
  emerald: { card: "bg-emerald-500/10 border-emerald-500/25", icon: "text-emerald-400 bg-emerald-500/15", num: "text-emerald-400" },
  rose: { card: "bg-rose-500/10 border-rose-500/25", icon: "text-rose-400 bg-rose-500/15", num: "text-rose-400" },
  amber: { card: "bg-amber-500/10 border-amber-500/25", icon: "text-amber-400 bg-amber-500/15", num: "text-amber-400" },
  violet: { card: "bg-violet-500/10 border-violet-500/25", icon: "text-violet-400 bg-violet-500/15", num: "text-violet-400" },
} as const;

/** AI hisobotining bitta bo'limi — squircle kartochka. */
function ReportCard({ icon: Icon, tone, title, items, numbered }: {
  icon: React.ElementType; tone: keyof typeof TONES; title: string; items: string[]; numbered?: boolean;
}) {
  const c = TONES[tone];
  return (
    <section className={`rounded-2xl border p-3.5 ${c.card}`}>
      <div className="flex items-center gap-2 mb-2">
        <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${c.icon}`}>
          <Icon className="w-4 h-4" />
        </span>
        <h4 className="text-xs font-bold text-slate-100">{title}</h4>
      </div>
      <ul className="space-y-1.5">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-slate-300">
            <span className={`font-mono text-[11px] font-bold shrink-0 mt-0.5 ${c.num}`}>{numbered ? `${i + 1}.` : "—"}</span>
            <span className="whitespace-pre-wrap">{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
