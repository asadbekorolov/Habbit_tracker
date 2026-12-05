// Guruh tafsilotlari — ApproveTab.
import { Check, X, ShieldCheck, MessageSquare, AlertTriangle, Loader2 } from "lucide-react";
import type { GroupDetailState } from "../useGroupDetail";
import { getHabitCategory, getCategoryTheme } from "../../../../utils/categoryTheme";
import { publicName, nameInitials } from "../../../../utils/publicName";

export function ApproveTab({ s }: { s: GroupDetailState }) {
  const { t, pendingApprovals, approvingIds, error, rejectLogId, setRejectLogId, setRejectReason, handleApprove } = s;

  return (
    <div className="flex flex-col gap-3">
      {error && !rejectLogId && <p className="text-xs px-1" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
      {pendingApprovals.length === 0 ? (
        <div className="card-surface p-10 flex flex-col items-center gap-3">
          <ShieldCheck size={32} style={{ color: "var(--color-emerald-400)" }} />
          <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t('groups_all_checked')}</p>
          <p className="text-xs text-center" style={{ color: "var(--muted-foreground)" }}>
            {t('groups_no_pending')}
          </p>
        </div>
      ) : (
        <>
          <p className="text-xs px-1" style={{ color: "var(--muted-foreground)" }}>
            {`${t('groups_pending_count').replace('{n}', String(pendingApprovals.length))}`}
          </p>
          {pendingApprovals.map((item) => {
            const p = item.profiles;
            const h = item.group_habits;
            if (!p || !h) return null;
            const initials = nameInitials(publicName(p));
            const habitTheme = getCategoryTheme(getHabitCategory(h.name, h.emoji));
            const approving = approvingIds.has(item.id);
            return (
              <div key={item.id} style={{ border: "1px solid rgba(251,191,36,0.2)" }} className="card-surface p-4">
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden"
                    style={{ background: p.avatar_color || "var(--color-emerald-400)", color: "#0B0F17" }}>
                    {p.avatar_url ? <img src={p.avatar_url} alt="" className="w-9 h-9 object-cover" /> : initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{publicName(p)}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <habitTheme.icon size={13} color={habitTheme.color} className="shrink-0" />
                      <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>{h.name}</span>
                    </div>
                    <p className="text-[11px] mt-0.5 font-mono" style={{ color: "var(--muted-foreground)" }}>
                      {item.log_date}
                    </p>
                  </div>
                  <div className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                    style={{ background: "rgba(251,191,36,0.15)", color: "#FBBF24" }}>
                    {t('pending')}
                  </div>
                </div>

                {item.proof_note && (
                  <div className="mb-3 p-2.5 rounded-xl flex items-start gap-2"
                    style={{ background: "rgba(255,255,255,0.04)" }}>
                    <MessageSquare size={13} style={{ color: "var(--muted-foreground)", flexShrink: 0, marginTop: 1 }} />
                    <p className="text-xs leading-relaxed" style={{ color: "var(--foreground)" }}>{item.proof_note}</p>
                  </div>
                )}

                <div className="flex gap-2">
                  <button type="button" disabled={approving} onClick={() => { setRejectLogId(item.id); setRejectReason(""); }}
                    className="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-xl text-xs font-semibold transition-all"
                    style={{ background: "rgba(248,113,113,0.1)", color: "#F87171", border: "1px solid rgba(248,113,113,0.2)" }}>
                    <X size={13} /> {t('reject')}
                  </button>
                  <button type="button" disabled={approving} onClick={() => handleApprove(item.id)}
                    className="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-xl text-xs font-semibold transition-all bg-emerald-400/15 text-emerald-400 border border-emerald-400/30 disabled:opacity-60">
                    {approving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} {t('groups_approve_btn')}
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
