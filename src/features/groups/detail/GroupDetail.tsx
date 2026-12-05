// Guruh tafsilotlari.
import { Plus, ArrowLeft, Copy, Check, Crown, Loader2, Trash2, X, XCircle, Send, Pencil, Settings, LogOut, AlertTriangle, Target, RotateCw } from "lucide-react";
import { addGroupHabit, updateGroupHabit } from "../../../services/db";
import type { Profile } from "../../../services/supabase";
import { AddGroupHabitModal } from "../../../components/AddGroupHabitModal";
import { Sheet, sheetBtn } from "../../../components/Sheet";
import { cleanHabitName } from "../../../components/HabitIcon";
import { getHabitCategory, getCategoryTheme } from "../../../utils/categoryTheme";
import { useGroupDetail } from "./useGroupDetail";
import { useConfirmTap } from "../../../hooks/useConfirmTap";
import { HabitsTab } from "./tabs/HabitsTab";
import { MembersTab } from "./tabs/MembersTab";
import { LeaderboardTab } from "./tabs/LeaderboardTab";
import { StatsTab } from "./tabs/StatsTab";
import { TeamsTab } from "./tabs/TeamsTab";
import { ApproveTab } from "./tabs/ApproveTab";

// Kichik "chip" tugmalar ko'rinishda 28px, lekin bosish maydoni 40px
// (ko'rinmas ::before qatlami yuqoriga/pastga 6px kengaytiradi).
const CHIP_HIT = "relative h-7 before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']";

export function GroupDetail(props: { profile: Profile; group: any; onBack: () => void;
  onGroupRemoved: (groupId: string) => void;
  inputStyle: React.CSSProperties;
  onUserClick?: (userId: string) => void;
}) {
  const s = useGroupDetail(props);
  const leaveConfirm = useConfirmTap();
  const { group, onBack, inputStyle, t, activeTab, setActiveTab, members, habits, setHabits, pendingApprovals, loading, error, setError, loadError, copied, tgLink, showTgEdit, setShowTgEdit, tgInput, setTgInput, savingTg, proofHabitId, setProofHabitId, proofNote, setProofNote, proofCount, setProofCount, submitting, rejectLogId, setRejectLogId, rejectReason, setRejectReason, rejecting, showAddHabit, setShowAddHabit, editingHabitId, setEditingHabitId, isOwner, isAdmin, showSettings, setShowSettings, leaveError, setLeaveError, leaving, confirmDelete, setConfirmDelete, deletingGroup, submitHabit, handleRejectSubmit, resetHabitForm, handleLeaveGroup, handleDeleteGroup, copyInviteCode, handleSaveTgLink, tabs } = s;

  const [codePrefix, codeSuffix = ""] = t('groups_code_label').split('{code}');

  // Isbot oynasi uchun odat (oyna yopilayotganda undefined bo'lishi mumkin)
  const proofHabit = proofHabitId ? habits.find(h => h.id === proofHabitId) : undefined;
  const needsCount = !!proofHabit && (proofHabit.target_value > 1 || !!proofHabit.unit);
  const ProofIcon = proofHabit ? getCategoryTheme(getHabitCategory(proofHabit.name, proofHabit.emoji)).icon : Target;
  const closeProof = () => { setProofHabitId(null); setProofNote(""); setProofCount(1); };
  const closeReject = () => { setRejectLogId(null); setRejectReason(""); setError(""); };
  const closeTgEdit = () => { setShowTgEdit(false); setError(""); };

  return (
    <div className="max-w-2xl">
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <button type="button" onClick={onBack} aria-label={t('back')}
          className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl"
          style={{ background: "rgba(255,255,255,0.06)" }}>
          <ArrowLeft size={16} style={{ color: "var(--foreground)" }} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold truncate" style={{ color: "var(--foreground)" }}>{group.name}</h2>
            {isAdmin && <Crown size={14} style={{ color: "#FBBF24" }} />}
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-xs" style={{ color: "var(--muted-foreground)" }}><span className="font-mono">{members.length}</span> {t('groups_member')}</span>
            {isAdmin && group.invite_code && (
              <button type="button" onClick={copyInviteCode}
                className={`${CHIP_HIT} flex items-center gap-1 text-xs px-2 rounded-lg bg-emerald-400/10 text-emerald-400`}>
                {copied ? <Check size={11} /> : <Copy size={11} />}
                {copied ? t('copied') : <span>{codePrefix}<span className="font-mono">{group.invite_code}</span>{codeSuffix}</span>}
              </button>
            )}
          </div>
          {/* Telegram group link */}
          <div className="flex items-center gap-1.5 mt-1.5">
            {tgLink ? (
              <a href={tgLink.startsWith("http") ? tgLink : `https://t.me/${tgLink.replace("@", "")}`}
                target="_blank" rel="noopener noreferrer"
                className={`${CHIP_HIT} flex items-center gap-1 text-[11px] px-2 rounded-lg`}
                style={{ background: "rgba(56,189,248,0.12)", color: "#38BDF8", border: "1px solid rgba(56,189,248,0.25)" }}>
                <Send size={10} /> {t('groups_open_tg_group')}
              </a>
            ) : isAdmin ? (
              <button type="button" onClick={() => { setTgInput(""); setShowTgEdit(true); }}
                className={`${CHIP_HIT} flex items-center gap-1 text-[11px] px-2 rounded-lg`}
                style={{ background: "rgba(56,189,248,0.08)", color: "#38BDF8", border: "1px solid rgba(56,189,248,0.2)" }}>
                <Plus size={10} /> {t('groups_add_tg_link')}
              </button>
            ) : null}
            {isAdmin && tgLink && (
              <button type="button" onClick={() => { setTgInput(tgLink); setShowTgEdit(true); }}
                aria-label={t('edit')}
                className="w-10 h-10 -my-1.5 flex items-center justify-center rounded-xl"
                style={{ color: "var(--muted-foreground)" }}>
                <Pencil size={11} />
              </button>
            )}
          </div>
        </div>
        {isAdmin && (
          <button type="button" onClick={() => { setEditingHabitId(null); setShowAddHabit(true); setError(""); }}
            className="flex items-center gap-1.5 px-3 h-10 rounded-xl text-xs font-medium"
            style={{ background: "var(--neon-green)", color: "#0B0F17" }}>
            <Plus size={13} /> {t('groups_add_habit_btn')}
          </button>
        )}
        <button type="button" onClick={() => { setShowSettings(true); setLeaveError(""); setConfirmDelete(false); }}
          aria-label={t('groups_settings_title')}
          className="w-10 h-10 flex items-center justify-center rounded-xl shrink-0"
          style={{ background: "rgba(255,255,255,0.06)" }}>
          <Settings size={16} style={{ color: "var(--foreground)" }} />
        </button>
      </div>

      {/* Tabs — scrollable on mobile */}
      <div className="flex gap-1 mb-5 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className="flex-shrink-0 flex items-center gap-1.5 px-3 h-10 rounded-xl text-xs font-medium transition-all"
            style={{
              background: activeTab === t.id
                ? (t.id === "approve" ? "rgb(var(--brand-light-rgb) / 0.15)" : "rgba(255,255,255,0.12)")
                : "transparent",
              color: activeTab === t.id
                ? (t.id === "approve" ? "var(--color-emerald-400)" : "var(--foreground)")
                : "var(--muted-foreground)",
              border: activeTab === t.id
                ? (t.id === "approve" ? "1px solid rgb(var(--brand-light-rgb) / 0.3)" : `1px solid rgba(255,255,255,0.1)`)
                : "1px solid transparent",
              fontWeight: t.id === "approve" && pendingApprovals.length > 0 ? 700 : undefined,
            }}>
            <t.icon size={13} />
            {t.label}
          </button>
        ))}
      </div>

      {loadError && !loading && (
        <div className="card-surface flex items-center gap-3 p-3 mb-3" style={{ border: "1px solid rgba(248,113,113,0.25)" }}>
          <AlertTriangle size={16} className="shrink-0" style={{ color: "var(--coral-red)" }} />
          <p className="flex-1 text-xs" style={{ color: "var(--foreground)" }}>{loadError}</p>
          <button type="button" onClick={() => s.loadAll()}
            className="flex items-center gap-1.5 px-3 h-10 shrink-0 rounded-xl text-xs font-semibold bg-white/5"
            style={{ color: "var(--foreground)" }}>
            <RotateCw size={13} /> {t('retry')}
          </button>
        </div>
      )}

      {/* Proof note modal */}
      <Sheet
        open={!!proofHabitId}
        onClose={closeProof}
        size="sm"
        title={proofHabit ? cleanHabitName(proofHabit.name) : undefined}
        description={t('groups_proof_ph')}
        icon={<ProofIcon className="w-5 h-5" />}
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={closeProof} className={sheetBtn.secondary}>
              {t('cancel_short')}
            </button>
            <button type="button" onClick={submitHabit} disabled={submitting} className={sheetBtn.primary}>
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {t('done_mark')}
            </button>
          </div>
        }
      >
        {needsCount && (
          <div className="mb-3">
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "var(--muted-foreground)" }}>
              {t('groups_how_many')} {proofHabit?.unit ? `(${s.unitLabel(proofHabit.unit)})` : ""}
            </label>
            <input
              type="number" min={1} max={9999}
              className="font-mono"
              style={{ ...inputStyle, textAlign: "center" }}
              value={proofCount === 0 ? "" : proofCount}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") { setProofCount(0); return; }
                setProofCount(Math.max(0, Math.min(9999, parseInt(raw) || 0)));
              }}
              onBlur={() => setProofCount((v) => Math.max(1, v))}
            />
          </div>
        )}
        <textarea
          style={{ ...inputStyle, resize: "none", minHeight: 72, lineHeight: 1.5, fontSize: 13 }}
          placeholder={t('groups_proof_hint')}
          value={proofNote}
          onChange={(e) => setProofNote(e.target.value)}
          maxLength={200}
          rows={3}
          autoFocus
        />
        <p className="text-[11px] text-right font-mono" style={{ color: "var(--muted-foreground)" }}>{proofNote.length}/200</p>
        {error && <p className="text-xs mt-2" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
      </Sheet>

      {/* Guruh sozlamalari modal */}
      <Sheet
        open={showSettings}
        onClose={() => setShowSettings(false)}
        variant="dialog"
        title={t('groups_settings_title')}
        icon={<Settings className="w-5 h-5" />}
        tone="neutral"
      >
        {leaveError && (
          <p className="text-xs mb-3" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{leaveError}</p>
        )}

        <button type="button" onClick={() => leaveConfirm.tap("leave", handleLeaveGroup)} disabled={leaving || deletingGroup}
          className={`w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium mb-2 border transition-colors ${
            leaveConfirm.isArmed("leave") ? "bg-rose-500/15 text-rose-400 border-rose-500/40" : "bg-white/5 border-transparent"
          }`}
          style={{ color: leaveConfirm.isArmed("leave") ? undefined : "var(--foreground)", opacity: leaving ? 0.6 : 1 }}>
          {leaving ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />}
          {leaveConfirm.isArmed("leave") ? t('groups_leave_confirm') : t('groups_leave')}
        </button>

        {isOwner && (
          <button type="button" onClick={handleDeleteGroup} disabled={leaving || deletingGroup}
            className="w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium"
            style={{
              background: confirmDelete ? "rgba(248,113,113,0.15)" : "rgba(248,113,113,0.08)",
              color: "#F87171", border: `1px solid rgba(248,113,113,${confirmDelete ? 0.4 : 0.2})`,
              opacity: deletingGroup ? 0.6 : 1,
            }}>
            {deletingGroup ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
            {confirmDelete ? t('groups_delete_confirm') : t('groups_delete')}
          </button>
        )}
      </Sheet>

      {/* Reject modal */}
      <Sheet
        open={!!rejectLogId}
        onClose={closeReject}
        variant="dialog"
        title={t('groups_reject_reason')}
        description={t('groups_reject_hint')}
        icon={<XCircle className="w-5 h-5" />}
        tone="danger"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={closeReject} className={sheetBtn.secondary}>
              {t('cancel_short')}
            </button>
            <button type="button" onClick={handleRejectSubmit} disabled={rejecting || !rejectReason.trim()} className={sheetBtn.danger}>
              {rejecting ? <Loader2 size={15} className="animate-spin" /> : <X size={15} />}
              {t('reject')}
            </button>
          </div>
        }
      >
        <textarea
          style={{ ...inputStyle, resize: "none", minHeight: 72, fontSize: 13 }}
          placeholder={t('groups_reject_ph')}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          rows={3} autoFocus
        />
        {error && <p className="text-xs mt-2" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
      </Sheet>

      {/* Telegram link edit modal */}
      <Sheet
        open={showTgEdit}
        onClose={closeTgEdit}
        variant="dialog"
        title={t('groups_tg_link')}
        description={t('groups_tg_hint')}
        icon={<Send className="w-5 h-5 text-sky-400" />}
        tone="neutral"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={closeTgEdit} className={sheetBtn.secondary}>
              {t('cancel_short')}
            </button>
            <button type="button" onClick={handleSaveTgLink} disabled={savingTg} className={sheetBtn.primary}>
              {savingTg ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {t('save')}
            </button>
          </div>
        }
      >
        <input
          style={inputStyle}
          placeholder={t('groups_tg_ph')}
          value={tgInput}
          onChange={(e) => setTgInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSaveTgLink()}
          autoFocus
        />
        {error && <p className="text-xs mt-2" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
      </Sheet>

      <AddGroupHabitModal
        isOpen={showAddHabit}
        onClose={resetHabitForm}
        initialData={editingHabitId ? habits.find(h => h.id === editingHabitId) : undefined}
        onAdd={async (habitData) => {
          if (editingHabitId) {
            const h = await updateGroupHabit(editingHabitId, {
              name: habitData.name,
              emoji: habitData.emoji,
              type: habitData.type,
              target_value: habitData.target_value,
              unit: habitData.unit
            });
            setHabits((prev) => prev.map((x) => x.id === editingHabitId ? h : x));
          } else {
            const h = await addGroupHabit(group.id, habitData.name, habitData.emoji, habitData.type, habitData.target_value, habitData.unit);
            setHabits((prev) => [...prev, h]);
          }
          // Guruh odati a'zolarning shaxsiy ro'yxatiga ham tushadi
          s.refreshPersonalHabits();
        }}
      />

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <Loader2 size={22} className="animate-spin" style={{ color: "var(--neon-green)" }} />
        </div>
      ) : (
        <>
          {/* ── HABITS TAB ── */}
          {activeTab === "habits" && <HabitsTab s={s} />}

          {/* ── MEMBERS TAB ── */}
          {activeTab === "members" && <MembersTab s={s} />}

          {/* ── LEADERBOARD TAB ── */}
          {activeTab === "leaderboard" && <LeaderboardTab s={s} />}

          {/* ── STATS TAB ── */}
          {activeTab === "stats" && <StatsTab s={s} />}

          {/* ── TEAMS TAB ── */}
          {activeTab === "teams" && <TeamsTab s={s} />}

          {/* ── APPROVE TAB (admin only) ── */}
          {activeTab === "approve" && isAdmin && <ApproveTab s={s} />}
        </>
      )}
    </div>
  );
}
