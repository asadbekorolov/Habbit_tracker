// G7: musobaqalar, guruh seriyasi va haftalik xulosa kartalari + oynalar.
import { useRef, useState, type ReactNode } from "react";
import {
  Flag, Target, Plus, ChevronRight, Flame, Moon, CalendarCheck, Crown, TrendingUp, Share2, X, Loader2,
  Trash2, Check, AlertTriangle, CheckCircle2, Circle, Trophy, RotateCw,
} from "lucide-react";
import { toast } from "sonner";
import type { GroupDetailState } from "../useGroupDetail";
import { Sheet, sheetBtn } from "../../../../components/Sheet";
import { ConfirmIconButton } from "../../../../components/ConfirmIconButton";
import { cleanHabitName } from "../../../../components/HabitIcon";
import { shortDate } from "../../groupsShared";
import { MemberAvatar } from "../social/SocialParts";
import { publicName } from "../../../../utils/publicName";
import { visibleRanking } from "../../../../utils/groupFeed";
import {
  challengeStatus, daysLeft, teamTotal, contributions, dailyStandings, MAX_ACTIVE_CHALLENGES,
  type Challenge,
} from "../../../../utils/groupChallenge";
import { getPosterFontCSS } from "../../../../utils/posterFonts";
import { shareImage } from "../../../../utils/share";
import type { ChallengeStart } from "../useGroupChallenges";

const fmt = (n: number) => n.toLocaleString("en-US").replace(/,/g, " ");

function Bar({ pct, color = "var(--neon-green)" }: { pct: number; color?: string }) {
  return (
    <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </div>
  );
}

function namesHidden(s: GroupDetailState) {
  return !s.isAdmin && s.ratingMode === "self";
}

function statusLine(s: GroupDetailState, c: Challenge): string {
  const st = challengeStatus(c, s.today);
  if (st === "ended") return s.t("groups_ch_ended");
  const n = String(daysLeft(c, s.today));
  return st === "upcoming" ? s.t("groups_ch_starts_in").replace("{n}", n) : s.t("groups_ch_days_left").replace("{n}", n);
}

function habitLabel(s: GroupDetailState, c: Challenge): string {
  return c.group_habit_id ? cleanHabitName(c.group_habits?.name || "") : s.t("groups_ch_any_habit");
}

function unitOf(s: GroupDetailState, c: Challenge): string {
  return c.group_habit_id && c.group_habits?.unit ? s.unitLabel(c.group_habits.unit) : "";
}

// ── Guruh seriyasi ───────────────────────────────────────────────
export function GroupStreakCard({ s }: { s: GroupDetailState }) {
  const { t, groupStreak: g, participants, habits } = s;
  if (participants.length < 2 || habits.length === 0) return null;
  const hint = g.todayComplete ? t("groups_streak_all_done")
    : g.todayNeeded === 0 ? t("groups_streak_rest") : t("groups_streak_hint");
  return (
    <div className="card-surface p-3.5 flex items-center gap-3">
      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${g.current > 0 ? "bg-amber-400/15" : "bg-white/[0.05]"}`}>
        {g.todayNeeded === 0 && !g.todayComplete
          ? <Moon size={20} style={{ color: "var(--muted-foreground)" }} />
          : <Flame size={20} className={g.current > 0 ? "text-amber-400" : ""} style={g.current > 0 ? undefined : { color: "var(--muted-foreground)" }} />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>{t("groups_streak_title")}</p>
        <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>
          <span className="font-mono text-base">{g.current}</span> {t("groups_streak_days")}
        </p>
        <p className="text-[11px] leading-snug" style={{ color: g.todayComplete ? "var(--color-emerald-400)" : "var(--muted-foreground)" }}>{hint}</p>
      </div>
      {g.todayNeeded > 0 && (
        <div className="text-right shrink-0 w-16">
          <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t("today")}</p>
          <p className="text-sm font-semibold font-mono" style={{ color: "var(--foreground)" }}>{g.todayDone}/{g.todayNeeded}</p>
          <Bar pct={(g.todayDone / g.todayNeeded) * 100} />
        </div>
      )}
    </div>
  );
}

// ── Haftalik xulosa ──────────────────────────────────────────────
export function WeekSummaryCard({ s }: { s: GroupDetailState }) {
  const { t, lang, weekSummary: w, weekVisible, hideWeekSummary, profileById, groupName } = s;
  const ref = useRef<HTMLDivElement>(null);
  const [sharing, setSharing] = useState(false);
  if (!weekVisible) return null;
  const hidden = namesHidden(s);
  const delta = w.total - w.prevTotal;
  // G'olib — server sovrin bergan a'zo (durang qoidasi bir xil bo'lsin)
  const top = s.weekWinner && s.weekWinner.score > 0 ? { userId: s.weekWinner.user_id, points: s.weekWinner.score } : w.top;
  const improved = w.improved && w.improved.userId !== top?.userId ? w.improved : null;

  async function share() {
    if (!ref.current || sharing) return;
    setSharing(true);
    try {
      const { toPng } = await import("html-to-image");
      const fontEmbedCSS = await getPosterFontCSS();
      const png = await toPng(ref.current, {
        backgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--app-bg").trim() || "#0D1117",
        pixelRatio: 2,
        cacheBust: false,
        filter: (node) => !(node instanceof HTMLElement && node.dataset.noshare === "1"),
        ...(fontEmbedCSS ? { fontEmbedCSS } : { skipFonts: true }),
      });
      const safe = `${groupName}-${w.weekStart}`.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 60);
      const r = await shareImage(png, {
        fileName: `${safe || "group-week"}.png`,
        title: groupName,
        text: t("groups_week_share_text").replace("{group}", groupName).replace("{n}", String(w.total)),
        dialogTitle: t("groups_week_share"),
      });
      if (r === "saved") toast.success(t("share_saved"));
      else if (r === "failed") toast.error(t("groups_stats_export_failed"));
    } catch (e) {
      console.error("week share", e);
      toast.error(t("groups_stats_export_failed"));
    } finally {
      setSharing(false);
    }
  }

  const person = (uid: string) => publicName(profileById[uid]);

  return (
    <div ref={ref} className="card-surface p-4" style={{ border: "1px solid rgb(var(--brand-light-rgb) / 0.25)" }}>
      <div className="flex items-start gap-2.5 mb-3">
        <CalendarCheck size={18} className="text-emerald-400 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{t("groups_week_title")}</p>
          <p className="text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>
            {groupName} · {shortDate(lang, w.weekStart)} – {shortDate(lang, w.weekEnd)}
          </p>
        </div>
        <button type="button" data-noshare="1" onClick={hideWeekSummary} aria-label={t("close")}
          className="w-10 h-10 -m-2.5 flex items-center justify-center rounded-xl shrink-0" style={{ color: "var(--muted-foreground)" }}>
          <X size={14} />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: t("groups_week_done"), value: fmt(w.total), extra: delta !== 0 ? `${delta > 0 ? "+" : ""}${delta}` : null, up: delta > 0 },
          { label: t("groups_week_active"), value: `${w.activeCount}/${w.memberCount}`, extra: null, up: false },
          { label: t("groups_week_perfect"), value: `${w.perfectDays}/7`, extra: null, up: false },
        ].map((x) => (
          <div key={x.label} className="rounded-xl bg-white/[0.04] p-2.5 min-w-0">
            <p className="text-base font-semibold font-mono leading-tight" style={{ color: "var(--foreground)" }}>
              {x.value}
              {x.extra && <span className={`text-[11px] ml-1 ${x.up ? "text-emerald-400" : "text-rose-400"}`}>{x.extra}</span>}
            </p>
            <p className="text-[10px] leading-tight mt-0.5" style={{ color: "var(--muted-foreground)" }}>{x.label}</p>
          </div>
        ))}
      </div>

      {!hidden && (top || improved) && (
        <div className="flex flex-col gap-2 mt-3">
          {top && (
            <div className="flex items-center gap-2.5 min-w-0">
              <Crown size={15} className="text-amber-400 shrink-0" />
              <MemberAvatar p={profileById[top.userId]} size={26} />
              <p className="flex-1 min-w-0 text-xs truncate" style={{ color: "var(--foreground)" }}>
                <span style={{ color: "var(--muted-foreground)" }}>{t("groups_week_winner")}: </span>{person(top.userId)}
              </p>
              <span className="text-xs font-mono shrink-0" style={{ color: "var(--foreground)" }}>{top.points} <span className="font-sans">{t("groups_points")}</span></span>
            </div>
          )}
          {improved && (
            <div className="flex items-center gap-2.5 min-w-0">
              <TrendingUp size={15} className="text-emerald-400 shrink-0" />
              <MemberAvatar p={profileById[improved.userId]} size={26} />
              <p className="flex-1 min-w-0 text-xs truncate" style={{ color: "var(--foreground)" }}>
                <span style={{ color: "var(--muted-foreground)" }}>{t("groups_week_improved")}: </span>{person(improved.userId)}
              </p>
              <span className="text-xs font-mono shrink-0 text-emerald-400">+{improved.delta}</span>
            </div>
          )}
        </div>
      )}

      <button type="button" data-noshare="1" onClick={share} disabled={sharing}
        className="mt-3 h-10 w-full rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-white/[0.06] disabled:opacity-60"
        style={{ color: "var(--foreground)" }}>
        {sharing ? <Loader2 size={13} className="animate-spin" /> : <Share2 size={13} />} {t("groups_week_share")}
      </button>
    </div>
  );
}

// ── Musobaqalar ro'yxati ─────────────────────────────────────────
function ChallengeCard({ s, c }: { s: GroupDetailState; c: Challenge }) {
  const { t, challengeLogs, profile } = s;
  const st = challengeStatus(c, s.today);
  const memberIds = s.participantIds;
  const isTeam = c.kind === "team";
  const Icon = isTeam ? Target : Flag;

  let body: React.ReactNode;
  if (isTeam) {
    const total = teamTotal(c, challengeLogs);
    const target = c.target || 1;
    const reached = !!c.goal_reached_at || total >= target;
    body = (
      <>
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          <span className="text-xs" style={{ color: reached ? "var(--color-emerald-400)" : "var(--muted-foreground)" }}>
            {reached ? t("groups_ch_goal_reached") : `${Math.min(100, Math.round((total / target) * 100))}%`}
          </span>
          <span className="text-xs font-mono" style={{ color: "var(--foreground)" }}>
            {fmt(total)} / {fmt(target)} <span className="font-sans">{unitOf(s, c)}</span>
          </span>
        </div>
        <Bar pct={(total / target) * 100} />
      </>
    );
  } else {
    const rows = dailyStandings(c, challengeLogs, memberIds, s.today);
    const me = rows.find((r) => r.userId === profile.id);
    const total = me?.total || rows[0]?.total || 0;
    body = st === "upcoming" ? null : (
      <>
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            {t("groups_ch_my_days").replace("{done}", String(me?.done || 0)).replace("{total}", String(total))}
          </span>
        </div>
        <Bar pct={total > 0 ? ((me?.done || 0) / total) * 100 : 0} />
      </>
    );
  }

  return (
    <button type="button" onClick={() => s.setOpenChallengeId(c.id)}
      className={`card-surface p-3.5 text-left w-full ${st === "ended" ? "opacity-80" : ""}`}>
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${isTeam ? "bg-sky-400/15 text-sky-400" : "bg-violet-400/15 text-violet-400"}`}>
          <Icon size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{c.title}</p>
          <p className="text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>
            {habitLabel(s, c)} · {statusLine(s, c)}
          </p>
        </div>
        <ChevronRight size={16} className="shrink-0" style={{ color: "var(--muted-foreground)" }} />
      </div>
      {body && <div className="mt-3">{body}</div>}
    </button>
  );
}

export function ChallengesSection({ s }: { s: GroupDetailState }) {
  const { t, challenges, challengesLoaded, challengesError, reloadChallenges, isAdmin, canAddChallenge, openCreateChallenge, habits } = s;
  // Yuklanmadi — "musobaqa yo'q" yoki "yaratish" emas, qayta urinish
  if (challengesLoaded && challengesError && challenges.length === 0) {
    return (
      <button type="button" onClick={() => reloadChallenges()}
        className="card-surface p-3.5 flex items-center justify-center gap-1.5 text-xs min-h-11" style={{ color: "var(--coral-red)" }}>
        <RotateCw size={13} className="shrink-0" /> {t("groups_load_failed_retry")}
      </button>
    );
  }
  if (!challengesLoaded || (challenges.length === 0 && !isAdmin)) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 px-1 mt-1">
        <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t("groups_ch_title")}</p>
        {isAdmin && challenges.length > 0 && canAddChallenge && (
          <button type="button" onClick={() => openCreateChallenge(habits)}
            className="h-10 px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 bg-white/[0.05]" style={{ color: "var(--foreground)" }}>
            <Plus size={13} /> {t("groups_ch_new")}
          </button>
        )}
      </div>
      {challenges.length === 0 ? (
        <button type="button" onClick={() => openCreateChallenge(habits)}
          className="card-surface p-3.5 flex items-center gap-3 text-left border border-dashed border-white/15">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-emerald-400/15 text-emerald-400">
            <Trophy size={18} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t("groups_ch_start_cta")}</p>
            <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t("groups_ch_start_hint")}</p>
          </div>
          <Plus size={16} className="shrink-0" style={{ color: "var(--muted-foreground)" }} />
        </button>
      ) : (
        challenges.map((c) => <ChallengeCard key={c.id} s={s} c={c} />)
      )}
    </div>
  );
}

// ── Musobaqa tafsiloti ───────────────────────────────────────────
function Row({ s, uid, right, pct, rank, highlight }: {
  s: GroupDetailState; uid: string; right: ReactNode; pct: number; rank?: number; highlight?: boolean;
}) {
  const p = s.profileById[uid];
  return (
    <div className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 ${highlight ? "bg-emerald-400/[0.07]" : ""}`}>
      {rank !== undefined && <span className="w-5 text-xs font-mono text-center shrink-0" style={{ color: "var(--muted-foreground)" }}>{rank}</span>}
      <MemberAvatar p={p} size={28} />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm truncate" style={{ color: "var(--foreground)" }}>{publicName(p)}</span>
          <span className="text-xs font-mono shrink-0" style={{ color: "var(--foreground)" }}>{right}</span>
        </div>
        <div className="mt-1"><Bar pct={pct} /></div>
      </div>
    </div>
  );
}

export function ChallengeSheet({ s }: { s: GroupDetailState }) {
  const { t, lang, openChallenge: c, setOpenChallengeId, challengeLogs, profile, isAdmin, ratingMode,
    deletingChallenge, handleDeleteChallenge } = s;
  const memberIds = s.participantIds;
  const close = () => setOpenChallengeId(null);

  let content: React.ReactNode = null;
  let resultLine: string | null = null;
  if (c) {
    const st = challengeStatus(c, s.today);
    if (c.kind === "team") {
      const total = teamTotal(c, challengeLogs);
      const target = c.target || 1;
      const contrib = contributions(c, challengeLogs, memberIds).reduce<{ userId: string; amount: number; rank: number }[]>(
        (acc, r, i) => [...acc, { ...r, rank: i > 0 && acc[i - 1].amount === r.amount ? acc[i - 1].rank : i + 1 }], []);
      const shown = visibleRanking(contrib, ratingMode, profile.id, isAdmin);
      const maxA = Math.max(1, contrib[0]?.amount || 0);
      content = (
        <>
          <div className="rounded-2xl bg-white/[0.04] p-4 mb-4">
            <p className="text-2xl font-semibold font-mono" style={{ color: "var(--foreground)" }}>
              {fmt(total)} <span className="text-sm opacity-60">/ {fmt(target)} <span className="font-sans">{unitOf(s, c)}</span></span>
            </p>
            <div className="mt-2"><Bar pct={(total / target) * 100} /></div>
            {(c.goal_reached_at || total >= target) && (
              <p className="text-xs mt-2 flex items-center gap-1.5 text-emerald-400"><CheckCircle2 size={13} /> {t("groups_ch_goal_reached")}</p>
            )}
          </div>
          <p className="text-xs font-semibold mb-2" style={{ color: "var(--muted-foreground)" }}>{t("groups_ch_contributions")}</p>
          {shown.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>{t("groups_ch_no_contrib")}</p>
          ) : (
            <div className="flex flex-col gap-1">
              {shown.map((r) => (
                <Row key={r.userId} s={s} uid={r.userId} rank={r.rank} right={<>{fmt(r.amount)} <span className="font-sans">{unitOf(s, c)}</span></>}
                  pct={(r.amount / maxA) * 100} highlight={r.userId === profile.id} />
              ))}
            </div>
          )}
        </>
      );
    } else {
      const rows = dailyStandings(c, challengeLogs, memberIds, s.today);
      const shown = visibleRanking(rows, ratingMode, profile.id, isAdmin);
      const total = rows[0]?.total || 0;
      if (st === "ended" && !namesHidden(s)) {
        const best = rows.filter((r) => r.rank === 1 && r.done > 0);
        const full = rows.filter((r) => total > 0 && r.done >= total).length;
        resultLine = [
          best.length > 0 ? t("groups_ch_winners").replace("{names}",
            best.slice(0, 3).map((r) => publicName(s.profileById[r.userId])).join(", ") + (best.length > 3 ? ` +${best.length - 3}` : "")) : null,
          t("groups_ch_full").replace("{n}", String(full)),
        ].filter(Boolean).join(" · ");
      }
      content = (
        <>
          <p className="text-xs font-semibold mb-2" style={{ color: "var(--muted-foreground)" }}>{t("groups_ch_standings")}</p>
          <div className="flex flex-col gap-1">
            {shown.map((r) => (
              <Row key={r.userId} s={s} uid={r.userId} rank={r.rank} right={`${r.done}/${r.total}`}
                pct={r.total > 0 ? (r.done / r.total) * 100 : 0} highlight={r.userId === profile.id} />
            ))}
          </div>
        </>
      );
    }
  }

  return (
    <Sheet
      open={!!c}
      onClose={close}
      title={c?.title}
      description={c ? `${habitLabel(s, c)} · ${shortDate(lang, c.start_date)} – ${shortDate(lang, c.end_date)} · ${statusLine(s, c)}` : undefined}
      icon={c?.kind === "team" ? <Target className="w-5 h-5 text-sky-400" /> : <Flag className="w-5 h-5 text-violet-400" />}
      tone="neutral"
    >
      {resultLine && (
        <div className="rounded-xl p-3 mb-4 flex items-start gap-2 bg-amber-400/10 border border-amber-400/25">
          <Trophy size={15} className="text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs" style={{ color: "var(--foreground)" }}>{resultLine}</p>
        </div>
      )}
      {content}
      {c && !isAdmin && ratingMode !== "full" && (
        <p className="text-[11px] mt-3" style={{ color: "var(--muted-foreground)" }}>{t("groups_ch_hidden_note")}</p>
      )}
      {c && isAdmin && (
        <div className="flex items-center justify-between gap-2 mt-5 pt-4 border-t border-white/[0.06]">
          <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>{t("groups_ch_delete")}</span>
          <ConfirmIconButton icon={Trash2} label={t("groups_ch_delete")} busy={deletingChallenge} onConfirm={() => handleDeleteChallenge(c.id)} />
        </div>
      )}
    </Sheet>
  );
}

// ── Yaratish oynasi ──────────────────────────────────────────────
export function CreateChallengeSheet({ s }: { s: GroupDetailState }) {
  const { t, inputStyle, habits, showCreateChallenge, setShowCreateChallenge, chTitle, setChTitle, chKind, setChKind,
    chHabitId, setChHabitId, chTarget, setChTarget, chStart, setChStart, chDays, setChDays, creatingChallenge,
    challengeError, createValid, daysValid, targetValid, submitChallenge } = s;
  const habit = habits.find((h: any) => h.id === chHabitId);
  const unit = habit?.unit ? s.unitLabel(habit.unit) : "";
  const label = (txt: string) => <p className="text-xs font-semibold mb-1.5 mt-4 first:mt-0" style={{ color: "var(--muted-foreground)" }}>{txt}</p>;
  const chip = (active: boolean) => `h-10 px-3 rounded-xl text-xs font-medium border ${
    active ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-400" : "bg-white/[0.05] border-transparent"}`;

  return (
    <Sheet
      open={showCreateChallenge}
      onClose={() => setShowCreateChallenge(false)}
      dismissible={!creatingChallenge}
      title={t("groups_ch_start_cta")}
      description={t("groups_ch_limit_note").replace("{n}", String(MAX_ACTIVE_CHALLENGES))}
      icon={<Trophy className="w-5 h-5 text-amber-400" />}
      tone="neutral"
      footer={
        <button type="button" onClick={submitChallenge} disabled={!createValid || creatingChallenge} className={sheetBtn.primary}>
          {creatingChallenge ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
          {t("groups_ch_create")}
        </button>
      }
    >
      {label(t("groups_ch_kind"))}
      <div className="flex flex-col gap-2">
        {([
          ["daily", Flag, t("groups_ch_kind_daily"), t("groups_ch_kind_daily_desc")],
          ["team", Target, t("groups_ch_kind_team"), t("groups_ch_kind_team_desc")],
        ] as const).map(([kind, Icon, title, desc]) => {
          const active = chKind === kind;
          return (
            <button key={kind} type="button" role="radio" aria-checked={active} onClick={() => setChKind(kind)}
              className={`w-full flex items-start gap-3 p-3 rounded-xl text-left border ${active ? "bg-emerald-400/10 border-emerald-400/30" : "bg-white/5 border-transparent"}`}>
              {active ? <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" /> : <Circle size={18} className="shrink-0 mt-0.5" style={{ color: "var(--muted-foreground)" }} />}
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-medium" style={{ color: "var(--foreground)" }}><Icon size={14} /> {title}</span>
                <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{desc}</span>
              </span>
            </button>
          );
        })}
      </div>

      {label(t("groups_ch_name"))}
      <input style={inputStyle} value={chTitle} onChange={(e) => setChTitle(e.target.value)} maxLength={60}
        placeholder={chKind === "team" ? t("groups_ch_name_ph_team") : t("groups_ch_name_ph")} />

      {label(t("groups_ch_habit"))}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setChHabitId("")} className={chip(chHabitId === "")} style={chHabitId === "" ? undefined : { color: "var(--foreground)" }}>
          {t("groups_ch_any_habit")}
        </button>
        {habits.map((h: any) => (
          <button key={h.id} type="button" onClick={() => setChHabitId(h.id)} className={`${chip(chHabitId === h.id)} max-w-full truncate`}
            style={chHabitId === h.id ? undefined : { color: "var(--foreground)" }}>
            {cleanHabitName(h.name)}
          </button>
        ))}
      </div>

      {chKind === "team" && (
        <>
          {label(t("groups_ch_target"))}
          <div className="flex items-center gap-2">
            <input style={{ ...inputStyle, flex: 1 }} inputMode="numeric" value={chTarget}
              onChange={(e) => setChTarget(e.target.value.replace(/[^\d]/g, "").slice(0, 7))} placeholder="1000" />
            <span className="text-sm shrink-0" style={{ color: "var(--muted-foreground)" }}>{unit || t("groups_ch_times")}</span>
          </div>
          <p className="text-[11px] mt-1" style={{ color: chTarget && !targetValid ? "var(--coral-red)" : "var(--muted-foreground)" }}>
            {chTarget && !targetValid ? t("groups_ch_err_target") : t("groups_ch_target_hint")}
          </p>
        </>
      )}

      {label(t("groups_ch_start"))}
      <div className="flex flex-wrap gap-2">
        {(["today", "tomorrow", "monday"] as ChallengeStart[]).map((k) => (
          <button key={k} type="button" onClick={() => setChStart(k)} className={chip(chStart === k)} style={chStart === k ? undefined : { color: "var(--foreground)" }}>
            {t(`groups_ch_start_${k}`)}
          </button>
        ))}
      </div>

      {label(t("groups_ch_days"))}
      <div className="flex flex-wrap items-center gap-2">
        {["7", "14", "21", "30"].map((d) => (
          <button key={d} type="button" onClick={() => setChDays(d)} className={`${chip(chDays === d)} font-mono w-12`} style={chDays === d ? undefined : { color: "var(--foreground)" }}>
            {d}
          </button>
        ))}
        <input style={{ ...inputStyle, width: 80 }} inputMode="numeric" value={chDays} aria-label={t("groups_ch_days")}
          onChange={(e) => setChDays(e.target.value.replace(/[^\d]/g, "").slice(0, 2))} />
      </div>
      {!daysValid && <p className="text-[11px] mt-1" style={{ color: "var(--coral-red)" }}>{t("groups_ch_err_days")}</p>}

      {challengeError && (
        <p className="text-xs mt-3" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{challengeError}</p>
      )}
    </Sheet>
  );
}
