// Guruh tafsilotlari — HabitsTab.
import { Trash2, Circle, Clock, MessageSquare, Pencil, ClipboardList, AlertTriangle, XCircle } from "lucide-react";
import { DATE_LOCALE } from "../../groupsShared";
import { parseDateStr } from "../../../../utils/date";
import { cleanHabitName } from "../../../../components/HabitIcon";
import { getHabitCategory, getCategoryTheme } from "../../../../utils/categoryTheme";
import type { GroupDetailState } from "../useGroupDetail";
import { ConfirmIconButton } from "../../../../components/ConfirmIconButton";

export function HabitsTab({ s }: { s: GroupDetailState }) {
  const { t, lang, recentRejections, habits, todayLogs, error, setError, proofHabitId, setProofHabitId, setProofCount, showAddHabit, isAdmin, openEditHabit, handleDeleteHabit, unitLabel, statusIcon, statusBg, statusBorder } = s;

  return (
    <div className="flex flex-col gap-3">
      {error && !proofHabitId && !showAddHabit && (
        <p className="text-xs px-1" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>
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
                {" · "}{parseDateStr(r.log_date).toLocaleDateString(DATE_LOCALE[lang], { day: "numeric", month: "short" })}
              </span>
              {r.reject_reason && <p className="mt-0.5" style={{ color: "var(--muted-foreground)" }}>{r.reject_reason}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Legend */}
      <div className="flex items-center gap-3 px-1 pb-1 flex-wrap">
        {[
          { color: "var(--color-emerald-400)", label: t('groups_approved') },
          { color: "#FBBF24", label: t('pending') },
          { color: "#F87171", label: t('rejected') },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
            <span className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{s.label}</span>
          </div>
        ))}
      </div>

      {habits.length === 0 ? (
        <div className="card-surface p-8 flex flex-col items-center gap-2">
          <ClipboardList size={28} style={{ color: "var(--muted-foreground)" }} />
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
            {isAdmin ? t('groups_first_habit') : t('groups_no_habits')}
          </p>
        </div>
      ) : (
        habits.map((habit) => {
          const logState = todayLogs[habit.id];
          const isMarked = logState?.completed;
          const canMark = !isMarked || logState?.status === "rejected";
          const category = getHabitCategory(habit.name, habit.emoji);
          const theme = getCategoryTheme(category);

          return (
            <div key={habit.id} className="card-surface overflow-hidden"
              style={{ background: (isMarked && statusBg(logState)) || undefined, border: statusBorder(logState) || undefined }}>
              <div className="flex items-center gap-3 p-4">
                <button
                  type="button"
                  onClick={() => { if (canMark) { setProofHabitId(habit.id); setProofCount(habit.target_value || 1); setError(""); } }}
                  aria-label={t('done_mark')}
                  aria-disabled={!canMark}
                  className="w-10 h-10 -m-[9px] flex items-center justify-center rounded-xl shrink-0 transition-all"
                  style={{ cursor: canMark ? "pointer" : "default" }}
                >
                  {isMarked ? statusIcon(logState) : <Circle size={22} style={{ color: "var(--muted-foreground)" }} />}
                </button>

                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-lg relative overflow-hidden transition-all duration-300"
                  style={{
                    background: theme.gradient,
                    border: `1px solid ${theme.border}`,
                    boxShadow: theme.shadow
                  }}
                >
                   <div className="absolute inset-0 bg-white/5 pointer-events-none" />
                   <theme.icon size={20} color={theme.color} strokeWidth={2.5} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium"
                      style={{ color: logState?.status === "approved" || logState?.status === "auto" ? "var(--color-emerald-400)" : "var(--foreground)" }}>
                      {cleanHabitName(habit.name)}
                    </p>
                    {habit.target_value > 1 && habit.unit && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded-md font-medium"
                        style={{ background: "rgba(255,255,255,0.07)", color: "var(--muted-foreground)" }}>
                        <span className="font-mono">{habit.target_value}</span> {unitLabel(habit.unit)}
                      </span>
                    )}
                    {habit.type === "negative" && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md" style={{ background: "rgba(248,113,113,0.1)", color: "#F87171" }}>{t('groups_negative_badge_lower')}</span>
                    )}
                  </div>
                  {logState?.status === "pending" && (
                    <p className="text-[11px] mt-0.5 flex items-center gap-1" style={{ color: "#FBBF24" }}>
                      <Clock size={10} /> {t('groups_pending_leader_approval')}
                    </p>
                  )}
                  {logState?.status === "rejected" && (
                    <p className="text-[11px] mt-0.5" style={{ color: "#F87171" }}>
                      {t('groups_rejected_retry').replace('{reason}', logState.rejectReason ? `: ${logState.rejectReason}` : "")}
                    </p>
                  )}
                  {logState?.proofNote && (logState.status === "pending" || logState.status === "approved") && (
                    <p className="text-[11px] mt-0.5 flex items-center gap-1" style={{ color: "var(--muted-foreground)" }}>
                      <MessageSquare size={10} /> {logState.proofNote}
                    </p>
                  )}
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => openEditHabit(habit)} aria-label={t('edit')}
                      className="w-10 h-10 flex items-center justify-center rounded-xl opacity-60 hover:opacity-100 transition-opacity"
                      style={{ color: "var(--muted-foreground)" }}>
                      <Pencil size={14} />
                    </button>
                    <ConfirmIconButton icon={Trash2} label={t('delete')}
                      onConfirm={() => handleDeleteHabit(habit.id)} />
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
      <p className="text-xs text-center mt-1" style={{ color: "var(--muted-foreground)" }}>
        {t('grp_today_summary')
          .replace('{approved}', String(Object.values(todayLogs).filter((l) => l.completed && (l.status === "approved" || l.status === "auto")).length))
          .replace('{pending}', String(Object.values(todayLogs).filter((l) => l.completed && l.status === "pending").length))
          .replace('{total}', String(habits.length))}
      </p>
    </div>
  );
}
