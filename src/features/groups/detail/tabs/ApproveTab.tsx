// Guruh tafsilotlari — ApproveTab.
import { Check, X, ShieldCheck, MessageSquare, AlertTriangle, Loader2, Users } from "lucide-react";
import type { GroupDetailState } from "../useGroupDetail";
import { getHabitCategory, getCategoryTheme } from "../../../../utils/categoryTheme";
import { publicName, nameInitials } from "../../../../utils/publicName";
import { addDays, getTashkentToday } from "../../../../utils/date";
import { shortDate } from "../../groupsShared";
import { useProofUrls } from "../useProofUrls";
import { ProofThumb } from "../social/ProofPhoto";
import { StoredVoice } from "../social/CommentParts";
import { SourceChip } from "../verify/VerifyParts";
import { normalizeVerifySource } from "../../../../utils/autoVerify";

export function ApproveTab({ s }: { s: GroupDetailState }) {
  const { t, lang, reviewItems: pendingApprovals, approvingIds, error, rejectLogId, setRejectLogId, setRejectReason, handleApprove, unitLabel, isAdmin } = s;
  const proofUrls = useProofUrls(pendingApprovals.map((p: any) => p.proof_path));
  const today = getTashkentToday();
  const dayLabel = (d: string) =>
    d === today ? t('today') : d === addDays(today, -1) ? t('yesterday')
      : shortDate(lang, d);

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
          {!isAdmin && (
            <p className="text-[11px] px-1 flex items-start gap-1.5" style={{ color: "var(--muted-foreground)" }}>
              <Users size={12} className="shrink-0 mt-0.5" /> {t('groups_peer_review_hint')}
            </p>
          )}
          {pendingApprovals.map((item: any) => {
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
                    <p className="text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>
                      {dayLabel(item.log_date)}
                      {(h.target_value > 1 || h.unit) && (
                        <>
                          {" · "}
                          <span className="font-mono" style={{ color: (item.reps || 0) >= (h.target_value || 1) ? "var(--color-emerald-400)" : "#FBBF24" }}>
                            {item.reps || 0}/{h.target_value || 1}
                          </span>
                          {h.unit ? ` ${unitLabel(h.unit)}` : ""}
                        </>
                      )}
                    </p>
                    {normalizeVerifySource(item.verify_source) === "spot" && (
                      <div className="flex mt-1.5"><SourceChip source="spot" t={t} /></div>
                    )}
                  </div>
                  <div className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                    style={{ background: "rgba(251,191,36,0.15)", color: "#FBBF24" }}>
                    {t('pending')}
                  </div>
                </div>

                {item.proof_path && (
                  <div className="mb-3 flex items-center gap-2.5">
                    <ProofThumb path={item.proof_path} url={proofUrls[item.proof_path]} size={72} />
                    <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t('groups_photo_tap_hint')}</p>
                  </div>
                )}

                {item.voice_path && (
                  <div className="mb-3"><StoredVoice path={item.voice_path} seconds={item.voice_seconds} t={t} /></div>
                )}

                {item.proof_note && (
                  <div className="mb-3 p-2.5 rounded-xl flex items-start gap-2"
                    style={{ background: "rgba(255,255,255,0.04)" }}>
                    <MessageSquare size={13} style={{ color: "var(--muted-foreground)", flexShrink: 0, marginTop: 1 }} />
                    <p className="text-xs leading-relaxed" style={{ color: "var(--foreground)" }}>{item.proof_note}</p>
                  </div>
                )}

                <div className="flex gap-2">
                  {isAdmin && (
                    <button type="button" disabled={approving} onClick={() => { setRejectLogId(item.id); setRejectReason(""); }}
                      className="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-xl text-xs font-semibold transition-all"
                      style={{ background: "rgba(248,113,113,0.1)", color: "#F87171", border: "1px solid rgba(248,113,113,0.2)" }}>
                      <X size={13} /> {t('reject')}
                    </button>
                  )}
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
