// Guruh — "Bugun": bugungi odatlar katta "Bajardim" tugmalari bilan, haftalik
// o'rnim, sardor uchun tekshirish banneri va yangi guruh qadamlari.
import { useState } from "react";
import { Trash2, Clock, MessageSquare, Pencil, ClipboardList, AlertTriangle, XCircle, Check, CheckCircle2, Plus, ShieldCheck, ChevronRight, Info, X, UserPlus, Trophy, RotateCw, Camera, Users, Zap, CalendarDays, Moon } from "lucide-react";
import { cleanHabitName } from "../../../../components/HabitIcon";
import { getHabitCategory, getCategoryTheme } from "../../../../utils/categoryTheme";
import type { GroupDetailState } from "../useGroupDetail";
import { ConfirmIconButton } from "../../../../components/ConfirmIconButton";
import { shortDate } from "../../groupsShared";
import { AnnouncementCard, WaitingCard, GroupFeed } from "../social/SocialParts";
import { ChallengesSection, GroupStreakCard, WeekSummaryCard } from "../challenges/ChallengeParts";
import { InactiveCard, ObserverNote } from "../classmode/ClassParts";
import { AutoCheckChip, SourceChip, TrustCard } from "../verify/VerifyParts";
import { DAYS_SHORT } from "../../../../utils/i18n";
import { daysLabel, normalizeApprovalMode } from "../../../../utils/groupSchedule";

const EXPLAINER_KEY = "groups_explainer_dismissed";

function explainerDismissed(): boolean {
  try { return localStorage.getItem(EXPLAINER_KEY) === "1"; } catch { return false; }
}

export function TodayTab({ s }: { s: GroupDetailState }) {
  const { t, lang, habits, todayLogs, recentRejections, error, proofHabitId, showAddHabit, isAdmin, editMode, setEditMode,
    openEditHabit, handleDeleteHabit, unitLabel, openProof, reviewItems, habitsToday, habitsOffToday, setActiveTab, myWeek, members,
    showSetup, setupSteps, setShowAddHabit, setEditingHabitId, setShowInvite, todayDoneCount, todayPendingCount, setError, ratingMode } = s;
  const [showExplainer, setShowExplainer] = useState(() => !explainerDismissed());

  const dismissExplainer = () => {
    setShowExplainer(false);
    try { localStorage.setItem(EXPLAINER_KEY, "1"); } catch { /* xotira yopiq */ }
  };
  const openAddHabit = () => { setEditingHabitId(null); setError(""); setShowAddHabit(true); };

  return (
    <div className="flex flex-col gap-3">
      {error && !proofHabitId && !showAddHabit && (
        <p className="text-xs px-1" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>
      )}

      {/* Sardor e'loni */}
      <AnnouncementCard s={s} />

      {/* O'tgan hafta xulosasi (yopilguncha) */}
      <WeekSummaryCard s={s} />

      {/* Sinf: o'qituvchi kuzatadi */}
      <ObserverNote s={s} />
      <TrustCard s={s} />

      {/* Yangi guruh: 3 qadam (sardor uchun) */}
      {showSetup && (
        <div className="card-surface p-4">
          <p className="text-sm font-semibold mb-3" style={{ color: "var(--foreground)" }}>{t('groups_setup_title')}</p>
          {([
            { done: setupSteps.habit, label: t('groups_setup_habit'), action: openAddHabit, actionLabel: t('groups_add_habit_btn'), icon: Plus },
            { done: setupSteps.invite, label: t('groups_setup_invite'), action: () => setShowInvite(true), actionLabel: t('groups_invite'), icon: UserPlus },
            { done: setupSteps.mark, label: t('groups_setup_mark'), action: null, actionLabel: "", icon: Check },
          ] as const).map((step, i) => (
            <div key={i} className="flex items-center gap-3 py-1.5">
              <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold font-mono ${
                step.done ? "bg-emerald-400/20 text-emerald-400" : "bg-white/[0.06] text-[var(--muted-foreground)]"}`}>
                {step.done ? <Check size={14} /> : i + 1}
              </span>
              <p className={`flex-1 text-sm ${step.done ? "line-through opacity-60" : ""}`} style={{ color: "var(--foreground)" }}>{step.label}</p>
              {!step.done && step.action && (
                <button type="button" onClick={step.action}
                  className="h-10 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 bg-emerald-400/15 text-emerald-400 shrink-0">
                  <step.icon size={13} /> {step.actionLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Sardor: tekshirish kerak */}
      {reviewItems.length > 0 && (
        <button type="button" onClick={() => setActiveTab("review")}
          className="card-surface flex items-center gap-3 p-3.5 text-left"
          style={{ border: "1px solid rgba(251,191,36,0.3)", background: "rgba(251,191,36,0.06)" }}>
          <ShieldCheck size={18} className="text-amber-400 shrink-0" />
          <p className="flex-1 text-sm font-medium" style={{ color: "var(--foreground)" }}>
            {t('groups_review_banner').replace('{n}', String(reviewItems.length))}
          </p>
          <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
        </button>
      )}

      {/* Haftalik o'rnim */}
      {myWeek && members.length > 1 && (
        <button type="button" onClick={() => setActiveTab("rating")}
          className="card-surface flex items-center gap-3 p-3.5 text-left">
          <Trophy size={18} className="text-amber-400 shrink-0" />
          <p className="flex-1 text-sm" style={{ color: "var(--foreground)" }}>
            {!isAdmin && ratingMode === "self"
              ? t('groups_my_week_points').replace('{points}', String(myWeek.points))
              : t('groups_my_week')
                .replace('{rank}', String(myWeek.rank))
                .replace('{total}', String(members.length))
                .replace('{points}', String(myWeek.points))}
          </p>
          <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
        </button>
      )}

      {/* Qanday ishlaydi */}
      {showExplainer && (
        <div className="card-surface flex items-start gap-3 p-3.5">
          <Info size={16} className="text-sky-400 shrink-0 mt-0.5" />
          <p className="flex-1 text-xs leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{t('groups_how_it_works')}</p>
          <button type="button" onClick={dismissExplainer} aria-label={t('close')}
            className="w-10 h-10 -m-2.5 flex items-center justify-center rounded-xl shrink-0" style={{ color: "var(--muted-foreground)" }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* O'tgan kunlarda rad etilgan belgilarim — sababi bilan */}
      {recentRejections.length > 0 && (
        <div className="card-surface p-3.5 flex flex-col gap-2" style={{ border: "1px solid rgba(248,113,113,0.25)" }}>
          <p className="text-xs font-semibold flex items-center gap-1.5" style={{ color: "#F87171" }}>
            <XCircle size={13} /> {t('groups_recent_rejections')}
          </p>
          {recentRejections.map((r: any) => (
            <div key={r.id} className="text-xs" style={{ color: "var(--foreground)" }}>
              <span className="font-medium">{cleanHabitName(r.group_habits?.name || "")}</span>
              <span style={{ color: "var(--muted-foreground)" }}>
                {" · "}{shortDate(lang, r.log_date)}
              </span>
              {r.reject_reason && <p className="mt-0.5" style={{ color: "var(--muted-foreground)" }}>{r.reject_reason}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Bugungi odatlar */}
      <div className="flex items-center justify-between gap-2 px-1 mt-1">
        <div className="min-w-0">
          <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t('groups_today_habits')}</p>
          {habitsToday.length > 0 && (
            <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
              {t('groups_today_progress')
                .replace('{done}', String(todayDoneCount))
                .replace('{total}', String(habitsToday.length))
                .replace('{pending}', String(todayPendingCount))}
            </p>
          )}
        </div>
        {isAdmin && (
          <div className="flex items-center gap-1.5 shrink-0">
            {habits.length > 0 && (
              <button type="button" onClick={() => setEditMode(!editMode)} aria-pressed={editMode}
                className={`h-10 px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 ${editMode ? "bg-white/[0.12]" : "bg-white/[0.05]"}`}
                style={{ color: "var(--foreground)" }}>
                {editMode ? <Check size={13} /> : <Pencil size={13} />} {editMode ? t('groups_edit_done') : t('edit')}
              </button>
            )}
            <button type="button" onClick={openAddHabit}
              className="h-10 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              style={{ background: "var(--neon-green)", color: "#0B0F17" }}>
              <Plus size={13} /> {t('groups_add_habit_btn')}
            </button>
          </div>
        )}
      </div>

      {habits.length === 0 ? (
        <div className="card-surface p-8 flex flex-col items-center gap-2">
          <ClipboardList size={28} style={{ color: "var(--muted-foreground)" }} />
          <p className="text-sm text-center" style={{ color: "var(--muted-foreground)" }}>
            {isAdmin ? t('groups_first_habit_hint') : t('groups_no_habits')}
          </p>
        </div>
      ) : !editMode && habitsToday.length === 0 ? (
        <div className="card-surface p-6 flex flex-col items-center gap-2">
          <Moon size={24} style={{ color: "var(--muted-foreground)" }} />
          <p className="text-sm text-center" style={{ color: "var(--muted-foreground)" }}>{t('groups_rest_day')}</p>
        </div>
      ) : (
        (editMode ? habits : habitsToday).map((habit) => {
          const logState = todayLogs[habit.id];
          const mode = normalizeApprovalMode(habit.approval_mode);
          const dLabel = daysLabel(habit.days_of_week, DAYS_SHORT[lang as "uz" | "ru" | "en"] || DAYS_SHORT.uz);
          const status = logState?.completed ? logState.status : null;
          const done = status === "approved" || status === "auto";
          const canMark = !status || status === "rejected";
          const theme = getCategoryTheme(getHabitCategory(habit.name, habit.emoji));

          return (
            <div key={habit.id} className="card-surface p-3.5"
              style={done ? { background: "rgb(var(--brand-light-rgb) / 0.06)", border: "1px solid rgb(var(--brand-light-rgb) / 0.3)" }
                : status === "pending" ? { border: "1px solid rgba(251,191,36,0.3)" }
                : status === "rejected" ? { border: "1px solid rgba(248,113,113,0.3)" } : undefined}>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 relative overflow-hidden"
                  style={{ background: theme.gradient, border: `1px solid ${theme.border}` }}>
                  <theme.icon size={20} color={theme.color} strokeWidth={2.5} />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: done ? "var(--color-emerald-400)" : "var(--foreground)" }}>
                    {cleanHabitName(habit.name)}
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                    {(habit.target_value > 1 || habit.unit) && (
                      <span className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
                        <span className="font-mono">{habit.target_value || 1}</span> {unitLabel(habit.unit)}
                      </span>
                    )}
                    {habit.type === "negative" && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md" style={{ background: "rgba(248,113,113,0.1)", color: "#F87171" }}>{t('groups_negative_badge_lower')}</span>
                    )}
                    {dLabel && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md flex items-center gap-1 bg-white/[0.05]" style={{ color: "var(--muted-foreground)" }}>
                        <CalendarDays size={10} /> {dLabel}
                      </span>
                    )}
                    {habit.require_photo && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md flex items-center gap-1 bg-sky-400/10 text-sky-400" title={t('groups_require_photo')}>
                        <Camera size={10} /> {t('groups_badge_photo')}
                      </span>
                    )}
                    {mode !== "admin" && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md flex items-center gap-1 bg-violet-400/10 text-violet-400">
                        {mode === "peer" ? <Users size={10} /> : <Zap size={10} />} {mode === "peer" ? t('groups_badge_peer') : t('groups_badge_auto')}
                      </span>
                    )}
                    {!done && <AutoCheckChip s={s} habit={habit} />}
                    {status && status !== "rejected" && <SourceChip source={logState?.source} t={t} />}
                  </div>
                </div>

                {editMode && isAdmin ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => openEditHabit(habit)} aria-label={t('edit')}
                      className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/[0.05]"
                      style={{ color: "var(--foreground)" }}>
                      <Pencil size={14} />
                    </button>
                    <ConfirmIconButton icon={Trash2} label={t('delete')} onConfirm={() => handleDeleteHabit(habit.id)} />
                  </div>
                ) : s.isObserver ? null : canMark ? (
                  <button type="button" onClick={() => openProof(habit)}
                    className="h-10 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
                    style={{ background: "var(--neon-green)", color: "#0B0F17" }}>
                    {status === "rejected" ? <RotateCw size={14} /> : <Check size={14} />}
                    {status === "rejected" ? t('groups_mark_again') : t('groups_mark_done')}
                  </button>
                ) : status === "pending" ? (
                  <span className="h-8 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 bg-amber-400/10 text-amber-400">
                    <Clock size={12} /> {t('pending')}
                  </span>
                ) : (
                  <span className="h-8 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 bg-emerald-400/10 text-emerald-400">
                    <CheckCircle2 size={12} /> {t('groups_approved')}
                  </span>
                )}
              </div>

              {status === "pending" && (
                <p className="text-[11px] mt-2 flex items-center gap-1" style={{ color: "#FBBF24" }}>
                  <Clock size={10} /> {t('groups_pending_leader_approval')}
                </p>
              )}
              {status === "rejected" && (
                <p className="text-[11px] mt-2" style={{ color: "#F87171" }}>
                  {t('groups_rejected_reason').replace('{reason}', logState?.rejectReason || t('groups_no_reason'))}
                </p>
              )}
              {logState?.proofNote && (status === "pending" || done) && (
                <p className="text-[11px] mt-1.5 flex items-center gap-1 truncate" style={{ color: "var(--muted-foreground)" }}>
                  <MessageSquare size={10} className="shrink-0" /> {logState.proofNote}
                </p>
              )}
            </div>
          );
        })
      )}

      {!editMode && habitsOffToday.length > 0 && habitsToday.length > 0 && (
        <p className="text-[11px] px-1 flex items-start gap-1.5" style={{ color: "var(--muted-foreground)" }}>
          <Moon size={12} className="shrink-0 mt-0.5" />
          <span>{t('groups_off_today').replace('{list}', habitsOffToday.map((h: any) => cleanHabitName(h.name)).join(", "))}</span>
        </p>
      )}

      {/* Guruh seriyasi va musobaqalar */}
      <GroupStreakCard s={s} />
      <ChallengesSection s={s} />

      {/* Bugun hali belgilamaganlar — turtki */}
      <WaitingCard s={s} />

      {/* Sardorga: 3+ kun faol bo'lmaganlar */}
      <InactiveCard s={s} />

      {/* Guruh lentasi */}
      <GroupFeed s={s} />
    </div>
  );
}
