// Guruh tafsilotlari — sarlavha, 4 yorliq va umumiy oynalar.
import { ArrowLeft, Copy, Check, Crown, Loader2, Trash2, X, XCircle, Send, Settings, LogOut, AlertTriangle, Target, RotateCw, UserPlus, Share2, ChevronRight, Shield, Pencil, Megaphone, EyeOff, Circle, CheckCircle2, Camera, ImagePlus, GraduationCap, QrCode, ShieldCheck, DoorOpen, BellOff, Bell } from "lucide-react";
import { addGroupHabit, updateGroupHabit } from "../../../services/db";
import type { Profile } from "../../../services/supabase";
import { AddGroupHabitModal } from "../../../components/AddGroupHabitModal";
import { Sheet, sheetBtn } from "../../../components/Sheet";
import { cleanHabitName } from "../../../components/HabitIcon";
import { getHabitCategory, getCategoryTheme } from "../../../utils/categoryTheme";
import { openExternal } from "../../../utils/share";
import { useGroupDetail } from "./useGroupDetail";
import { useConfirmTap } from "../../../hooks/useConfirmTap";
import { useRef, useState } from "react";
import { normalizeApprovalMode } from "../../../utils/groupSchedule";
import type { DetailTab } from "../groupsShared";
import { TodayTab } from "./tabs/TodayTab";
import { MembersTab } from "./tabs/MembersTab";
import { RatingTab } from "./tabs/RatingTab";
import { ApproveTab } from "./tabs/ApproveTab";
import { ChallengeSheet, CreateChallengeSheet } from "./challenges/ChallengeParts";
import { GroupKindSheet, InviteQrSheet } from "./classmode/ClassParts";
import { AutoVerifyPanel, TrustSheet } from "./verify/VerifyParts";
import { InviteExpiry, JoinModeSheet, ReportSheet } from "./admin/AdminParts";
import { VoiceProofField } from "./social/CommentParts";

function tgHref(link: string): string {
  if (link.startsWith("@")) return `https://t.me/${link.slice(1)}`;
  return link.startsWith("http") ? link : `https://${link}`;
}

export function GroupDetail(props: { profile: Profile; group: any; initialTab?: DetailTab | null; onBack: () => void;
  onGroupRemoved: (groupId: string) => void;
  onGroupUpdated?: (patch: Record<string, any>) => void;
  inputStyle: React.CSSProperties;
  onUserClick?: (userId: string) => void;
}) {
  const s = useGroupDetail(props);
  const leaveConfirm = useConfirmTap();
  const { group, onBack, inputStyle, t, activeTab, setActiveTab, members, habits, setHabits, loading, error, setError, loadError, copied, tgLink, showTgEdit, setShowTgEdit, tgInput, setTgInput, savingTg, proofHabitId, setProofHabitId, proofNote, setProofNote, proofCount, setProofCount, submitting, rejectLogId, setRejectLogId, rejectReason, setRejectReason, rejecting, showAddHabit, editingHabitId, isOwner, isAdmin, showSettings, setShowSettings, leaveError, setLeaveError, leaving, confirmDelete, setConfirmDelete, deletingGroup, submitHabit, handleRejectSubmit, resetHabitForm, handleLeaveGroup, handleDeleteGroup, handleSaveTgLink, announcement, showAnnEdit, setShowAnnEdit, annInput, setAnnInput, savingAnn, annError, openAnnEdit, saveAnnouncement, ratingMode, showRatingMode, setShowRatingMode, savingRatingMode, saveRatingMode, groupName, showRename, setShowRename, nameInput, setNameInput, savingName, openRename, handleRename, tabs, showInvite, setShowInvite, inviteCode, inviteLink, shareInvite, copyInviteCode } = s;

  // Isbot oynasi uchun odat (oyna yopilayotganda undefined bo'lishi mumkin)
  const proofHabit = proofHabitId ? habits.find(h => h.id === proofHabitId) : undefined;
  const needsCount = !!proofHabit && (proofHabit.target_value > 1 || !!proofHabit.unit);
  const ProofIcon = proofHabit ? getCategoryTheme(getHabitCategory(proofHabit.name, proofHabit.emoji)).icon : Target;
  const closeProof = () => { setProofHabitId(null); setProofNote(""); setProofCount(1); s.clearProofPhoto(); s.voice.clear(); };
  const photoInput = useRef<HTMLInputElement>(null);
  const [showQr, setShowQr] = useState(false);
  const proofMode = normalizeApprovalMode(proofHabit?.approval_mode);
  const proofDescription = isAdmin || proofMode === "auto" ? t('groups_proof_auto_note')
    : proofMode === "peer" ? t('groups_proof_peer_note') : t('groups_proof_pending_note');
  const photoMissing = !!proofHabit?.require_photo && !s.proofPhoto;
  const voiceMissing = !!proofHabit?.require_voice && !s.voice.clip;
  const closeReject = () => { setRejectLogId(null); setRejectReason(""); setError(""); };
  const closeTgEdit = () => { setShowTgEdit(false); setError(""); };
  const roleLabel = isOwner ? t('groups_role_owner') : isAdmin ? t('groups_role_coadmin') : null;

  return (
    <div className="max-w-2xl">
      {/* Sarlavha: 360px'da ham sig'adi — kod, havola va tahrirlash oynalarda */}
      <div className="flex items-center gap-2 mb-3">
        <button type="button" onClick={onBack} aria-label={t('back')}
          className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-white/[0.06]">
          <ArrowLeft size={16} style={{ color: "var(--foreground)" }} />
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold truncate" style={{ color: "var(--foreground)" }}>{groupName}</h2>
          <p className="text-xs flex items-center gap-1.5 min-w-0" style={{ color: "var(--muted-foreground)" }}>
            <span className="shrink-0"><span className="font-mono">{members.length}</span> {t('groups_member')}</span>
            {s.isClass && (
              <span className="flex items-center gap-1 shrink-0">· <GraduationCap size={11} className="text-sky-400 shrink-0" /> {t('groups_kind_class')}</span>
            )}
            {roleLabel && (
              <span className="flex items-center gap-1 truncate">
                · {isOwner ? <Crown size={11} className="text-amber-400 shrink-0" /> : <Shield size={11} className="text-sky-400 shrink-0" />} {roleLabel}
              </span>
            )}
          </p>
        </div>
        <button type="button" onClick={() => setShowInvite(true)}
          aria-label={t('groups_invite')}
          className="h-10 px-3 shrink-0 flex items-center gap-1.5 rounded-xl text-xs font-semibold bg-emerald-400/15 text-emerald-400 border border-emerald-400/25">
          <UserPlus size={15} /> <span className="hidden min-[380px]:inline">{t('groups_invite')}</span>
        </button>
        <button type="button" onClick={() => { setShowSettings(true); setLeaveError(""); setConfirmDelete(false); }}
          aria-label={t('groups_settings_title')}
          className="w-10 h-10 flex items-center justify-center rounded-xl shrink-0 bg-white/[0.06]">
          <Settings size={16} style={{ color: "var(--foreground)" }} />
        </button>
      </div>

      {tgLink && (
        <button type="button" onClick={() => openExternal(tgHref(tgLink))}
          className="mb-3 h-10 px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-medium"
          style={{ background: "rgba(56,189,248,0.1)", color: "#38BDF8", border: "1px solid rgba(56,189,248,0.22)" }}>
          <Send size={13} /> {t('groups_open_tg_group')}
        </button>
      )}

      {/* Yorliqlar — teng kenglikda, tekshirish soni belgisi bilan */}
      <div role="tablist" className="grid gap-1 mb-4 p-1 rounded-2xl bg-white/[0.04] border border-white/[0.06]"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button key={tab.id} type="button" role="tab" aria-selected={active} onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center justify-center gap-1.5 h-10 px-1 rounded-xl text-xs font-medium transition-colors min-w-0 ${
                active ? "bg-white/[0.1] text-[var(--foreground)]" : "text-[var(--muted-foreground)]"}`}>
              <tab.icon size={14} className="shrink-0 hidden min-[380px]:block" />
              <span className="truncate">{tab.label}</span>
              {tab.badge > 0 && (
                <span className="absolute -top-1 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold font-mono flex items-center justify-center shadow">
                  {tab.badge > 99 ? "99+" : tab.badge}
                </span>
              )}
            </button>
          );
        })}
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

      {/* Taklif qilish */}
      <Sheet
        open={showInvite}
        onClose={() => setShowInvite(false)}
        title={t('groups_invite_title')}
        description={t('groups_invite_desc')}
        icon={<UserPlus className="w-5 h-5" />}
        footer={
          <button type="button" onClick={shareInvite} disabled={!inviteLink} className={sheetBtn.primary}>
            <Share2 size={16} /> {t('groups_invite_share')}
          </button>
        }
      >
        <p className="text-[10px] font-black uppercase tracking-widest mb-2 text-slate-500">{t('groups_invite_code')}</p>
        <button type="button" onClick={copyInviteCode} disabled={!inviteCode}
          className="w-full flex items-center justify-between gap-3 px-4 h-14 rounded-2xl bg-white/[0.05] border border-white/10 active:scale-[0.99] transition-transform">
          <span className="text-2xl font-black font-mono tracking-[0.2em]" style={{ color: "var(--foreground)" }}>{inviteCode || "—"}</span>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400 shrink-0">
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('copied') : t('copy')}
          </span>
        </button>
        {inviteLink && (
          <p className="mt-3 text-xs break-all font-mono" style={{ color: "var(--muted-foreground)" }}>{inviteLink}</p>
        )}
        {inviteLink && (
          <button type="button" onClick={() => { setShowInvite(false); setShowQr(true); }}
            className="mt-3 h-11 w-full rounded-xl text-sm font-semibold flex items-center justify-center gap-2 bg-white/[0.06]"
            style={{ color: "var(--foreground)" }}>
            <QrCode size={16} /> {t('groups_qr_show')}
          </button>
        )}
        <InviteExpiry s={s} />
      </Sheet>

      {/* Belgilash (isbot) oynasi */}
      <Sheet
        open={!!proofHabitId}
        onClose={closeProof}
        size="sm"
        title={proofHabit ? cleanHabitName(proofHabit.name) : undefined}
        description={proofDescription}
        icon={<ProofIcon className="w-5 h-5" />}
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={closeProof} className={sheetBtn.secondary}>
              {t('cancel_short')}
            </button>
            <button type="button" onClick={() => submitHabit()} disabled={submitting || s.preparingPhoto || photoMissing || voiceMissing || s.voice.status === "recording"} className={sheetBtn.primary}>
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {t('done_mark')}
            </button>
          </div>
        }
      >
        {/* Taymer / Health Connect — rasm va sardor tasdig'i o'rniga */}
        <AutoVerifyPanel s={s} habit={proofHabit} />
        {needsCount && (
          <div className="mb-3">
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "var(--muted-foreground)" }}>
              {t('groups_how_many')} {proofHabit?.unit ? `(${s.unitLabel(proofHabit.unit)})` : ""}
            </label>
            <input
              type="number" min={1} max={9999} inputMode="numeric"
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
        {/* Rasmli isbot — ilova kamerasidan, sana-vaqt muhri bilan */}
        <input ref={photoInput} type="file" accept="image/*" capture="environment" className="hidden"
          onChange={(e) => { s.pickProofPhoto(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="mb-3">
          <label className="text-xs font-medium mb-1.5 flex items-center gap-1.5" style={{ color: "var(--muted-foreground)" }}>
            <Camera size={12} /> {proofHabit?.require_photo ? t('groups_photo_label_required') : t('groups_photo_label_optional')}
          </label>
          {s.proofPhoto ? (
            <div className="relative rounded-xl overflow-hidden border border-white/10">
              <img src={s.proofPhoto.url} alt={t('groups_photo_alt')} className="w-full max-h-56 object-cover" />
              <div className="absolute top-2 right-2 flex gap-1.5">
                <button type="button" onClick={() => photoInput.current?.click()} aria-label={t('groups_photo_retake')}
                  className="w-10 h-10 rounded-xl flex items-center justify-center bg-black/60 text-white">
                  <RotateCw size={15} />
                </button>
                <button type="button" onClick={s.clearProofPhoto} aria-label={t('delete')}
                  className="w-10 h-10 rounded-xl flex items-center justify-center bg-black/60 text-white">
                  <X size={15} />
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => photoInput.current?.click()} disabled={s.preparingPhoto}
              className={`w-full h-20 rounded-xl border border-dashed flex items-center justify-center gap-2 text-sm font-medium ${
                proofHabit?.require_photo ? "border-emerald-400/40 text-emerald-400 bg-emerald-400/5" : "border-white/15 bg-white/[0.03]"}`}
              style={proofHabit?.require_photo ? undefined : { color: "var(--muted-foreground)" }}>
              {s.preparingPhoto ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}
              {s.preparingPhoto ? t('groups_photo_preparing') : t('groups_photo_take')}
            </button>
          )}
        </div>

        {/* Ovozli isbot (074) — qiroat, til mashqi; talab qilinsa yoki ixtiyoriy */}
        <VoiceProofField voice={s.voice} required={!!proofHabit?.require_voice} t={t} />

        <label className="text-xs font-medium mb-1.5 block" style={{ color: "var(--muted-foreground)" }}>{t('groups_proof_ph')}</label>
        <textarea
          style={{ ...inputStyle, resize: "none", minHeight: 72, lineHeight: 1.5, fontSize: 13 }}
          placeholder={t('groups_proof_hint')}
          value={proofNote}
          onChange={(e) => setProofNote(e.target.value)}
          maxLength={200}
          rows={3}
        />
        <p className="text-[11px] text-right font-mono" style={{ color: "var(--muted-foreground)" }}>{proofNote.length}/200</p>
        {error && <p className="text-xs mt-2" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
      </Sheet>

      {/* Guruh sozlamalari */}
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

        {isAdmin && (
          <button type="button" onClick={openRename}
            className="w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium mb-2 bg-white/5 text-left"
            style={{ color: "var(--foreground)" }}>
            <Pencil size={16} className="text-emerald-400 shrink-0" />
            <span className="flex-1 min-w-0">
              {t('groups_rename')}
              <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>{groupName}</span>
            </span>
            <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
          </button>
        )}

        {isOwner && (
          <button type="button" onClick={() => { setShowSettings(false); s.setShowKind(true); }}
            className="w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium mb-2 bg-white/5 text-left"
            style={{ color: "var(--foreground)" }}>
            <GraduationCap size={16} className="text-sky-400 shrink-0" />
            <span className="flex-1 min-w-0">
              {t('groups_kind')}
              <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>
                {s.isClass ? t('groups_kind_class') : t('groups_kind_friends')}
              </span>
            </span>
            <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
          </button>
        )}

        {isAdmin && (
          <button type="button" onClick={() => { setShowSettings(false); openAnnEdit(); }}
            className="w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium mb-2 bg-white/5 text-left"
            style={{ color: "var(--foreground)" }}>
            <Megaphone size={16} className="text-amber-400 shrink-0" />
            <span className="flex-1 min-w-0">
              {t('groups_ann_edit')}
              <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>{announcement || t('groups_ann_none')}</span>
            </span>
            <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
          </button>
        )}

        {isAdmin && (
          <button type="button" onClick={() => { setShowSettings(false); setShowRatingMode(true); }}
            className="w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium mb-2 bg-white/5 text-left"
            style={{ color: "var(--foreground)" }}>
            <EyeOff size={16} className="text-violet-400 shrink-0" />
            <span className="flex-1 min-w-0">
              {t('groups_rating_mode')}
              <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>
                {ratingMode === "top3" ? t('groups_rating_mode_top3') : ratingMode === "self" ? t('groups_rating_mode_self') : t('groups_rating_mode_full')}
              </span>
            </span>
            <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
          </button>
        )}

        {isAdmin && (
          <button type="button" onClick={() => { setShowSettings(false); s.setShowJoinMode(true); }}
            className="w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium mb-2 bg-white/5 text-left"
            style={{ color: "var(--foreground)" }}>
            <DoorOpen size={16} className="text-sky-400 shrink-0" />
            <span className="flex-1 min-w-0">
              {t('groups_join_mode')}
              <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>
                {s.joinMode === "request" ? t('groups_join_mode_request') : t('groups_join_mode_open')}
              </span>
            </span>
            <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
          </button>
        )}

        {isAdmin && (
          <button type="button" onClick={() => { setShowSettings(false); s.setShowTrust(true); }}
            className="w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium mb-2 bg-white/5 text-left"
            style={{ color: "var(--foreground)" }}>
            <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
            <span className="flex-1 min-w-0">
              {t('groups_trust_mode')}
              <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>
                {s.trustAuto ? t('groups_trust_on') : t('groups_trust_off')}
              </span>
            </span>
            <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
          </button>
        )}

        {isAdmin && (
          <button type="button" onClick={() => { setShowSettings(false); setTgInput(tgLink); setShowTgEdit(true); setError(""); }}
            className="w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium mb-2 bg-white/5 text-left"
            style={{ color: "var(--foreground)" }}>
            <Send size={16} className="text-sky-400 shrink-0" />
            <span className="flex-1 min-w-0">
              {t('groups_tg_link')}
              <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>{tgLink || t('groups_tg_not_set')}</span>
            </span>
            <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
          </button>
        )}

        {/* Ovozsiz rejim — har bir a'zo o'zi uchun */}
        <button type="button" role="switch" aria-checked={s.muted} onClick={s.toggleMute} disabled={s.savingMute}
          className="w-full flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium mb-2 bg-white/5 text-left disabled:opacity-60"
          style={{ color: "var(--foreground)" }}>
          {s.muted ? <BellOff size={16} className="text-amber-400 shrink-0" /> : <Bell size={16} className="text-emerald-400 shrink-0" />}
          <span className="flex-1 min-w-0">
            {t('groups_mute')}
            <span className="block text-[11px]" style={{ color: "var(--muted-foreground)" }}>
              {s.muted ? t('groups_mute_on_desc') : t('groups_mute_off_desc')}
            </span>
          </span>
          {s.savingMute ? <Loader2 size={16} className="animate-spin shrink-0" /> : (
            <span className={`w-10 h-6 rounded-full p-0.5 shrink-0 transition-colors ${s.muted ? "bg-amber-400" : "bg-white/15"}`}>
              <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${s.muted ? "translate-x-4" : ""}`} />
            </span>
          )}
        </button>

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

      {/* Rad etish */}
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
          maxLength={500}
          rows={3} autoFocus
        />
        {error && <p className="text-xs mt-2" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
      </Sheet>

      {/* Musobaqalar (G7) */}
      <ChallengeSheet s={s} />
      <GroupKindSheet s={s} />
      <TrustSheet s={s} />
      <JoinModeSheet s={s} />
      <ReportSheet s={s} />
      <InviteQrSheet open={showQr} onClose={() => setShowQr(false)} s={s} />
      <CreateChallengeSheet s={s} />

      {/* Sardor e'loni */}
      <Sheet
        open={showAnnEdit}
        onClose={() => setShowAnnEdit(false)}
        variant="dialog"
        title={t('groups_ann_title')}
        description={t('groups_ann_hint')}
        icon={<Megaphone className="w-5 h-5 text-amber-400" />}
        tone="neutral"
        footer={
          <div className="flex gap-2">
            {announcement ? (
              <button type="button" onClick={() => saveAnnouncement(true)} disabled={savingAnn} className={sheetBtn.secondary}>
                <Trash2 size={15} /> {t('groups_ann_remove')}
              </button>
            ) : (
              <button type="button" onClick={() => setShowAnnEdit(false)} className={sheetBtn.secondary}>
                {t('cancel_short')}
              </button>
            )}
            <button type="button" onClick={() => saveAnnouncement()} disabled={savingAnn || !annInput.trim()} className={sheetBtn.primary}>
              {savingAnn ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {t('save')}
            </button>
          </div>
        }
      >
        <textarea
          style={{ ...inputStyle, resize: "none", minHeight: 96, fontSize: 14 }}
          placeholder={t('groups_ann_ph')}
          value={annInput}
          onChange={(e) => setAnnInput(e.target.value)}
          maxLength={500}
          rows={4} autoFocus
        />
        <p className="text-[11px] mt-1 text-right font-mono" style={{ color: "var(--muted-foreground)" }}>{annInput.length}/500</p>
        {annError && <p className="text-xs mt-1" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{annError}</p>}
      </Sheet>

      {/* Reyting ko'rinishi */}
      <Sheet
        open={showRatingMode}
        onClose={() => setShowRatingMode(false)}
        variant="dialog"
        title={t('groups_rating_mode')}
        description={t('groups_rating_mode_hint')}
        icon={<EyeOff className="w-5 h-5 text-violet-400" />}
        tone="neutral"
      >
        <div className="flex flex-col gap-2">
          {([
            ["full", t('groups_rating_mode_full'), t('groups_rating_mode_full_desc')],
            ["top3", t('groups_rating_mode_top3'), t('groups_rating_mode_top3_desc')],
            ["self", t('groups_rating_mode_self'), t('groups_rating_mode_self_desc')],
          ] as const).map(([mode, label, desc]) => {
            const active = ratingMode === mode;
            return (
              <button key={mode} type="button" role="radio" aria-checked={active} disabled={savingRatingMode}
                onClick={() => saveRatingMode(mode)}
                className={`w-full flex items-start gap-3 p-3 rounded-xl text-left border disabled:opacity-60 ${
                  active ? "bg-emerald-400/10 border-emerald-400/30" : "bg-white/5 border-transparent"}`}>
                {active ? <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" /> : <Circle size={18} className="shrink-0 mt-0.5" style={{ color: "var(--muted-foreground)" }} />}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium" style={{ color: "var(--foreground)" }}>{label}</span>
                  <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{desc}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Sheet>

      {/* Guruh nomi */}
      <Sheet
        open={showRename}
        onClose={() => { setShowRename(false); setError(""); }}
        variant="dialog"
        title={t('groups_rename')}
        icon={<Pencil className="w-5 h-5" />}
        tone="neutral"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => { setShowRename(false); setError(""); }} className={sheetBtn.secondary}>
              {t('cancel_short')}
            </button>
            <button type="button" onClick={handleRename} disabled={savingName || !nameInput.trim()} className={sheetBtn.primary}>
              {savingName ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {t('save')}
            </button>
          </div>
        }
      >
        <input
          style={inputStyle}
          placeholder={t('groups_name_ph')}
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleRename()}
          maxLength={60}
          autoFocus
        />
        {error && <p className="text-xs mt-2" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
      </Sheet>

      {/* Telegram havolasi */}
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
          autoCapitalize="off" autoComplete="off" spellCheck={false}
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
              unit: habitData.unit,
              approval_mode: habitData.approval_mode,
              require_photo: habitData.require_photo,
              days_of_week: habitData.days_of_week,
              auto_check: habitData.auto_check,
              // Faqat o'zgarganda yuboriladi (074 hali ishga tushmagan bazada ham ishlasin)
              ...(!!habitData.require_voice !== !!habits.find((x) => x.id === editingHabitId)?.require_voice ? { require_voice: !!habitData.require_voice } : {}),
            });
            setHabits((prev) => prev.map((x) => x.id === editingHabitId ? h : x));
          } else {
            const h = await addGroupHabit(group.id, habitData.name, habitData.emoji, habitData.type, habitData.target_value, habitData.unit, {
              approval_mode: habitData.approval_mode, require_photo: habitData.require_photo, days_of_week: habitData.days_of_week,
              auto_check: habitData.auto_check, require_voice: !!habitData.require_voice,
            });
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
          {activeTab === "today" && <TodayTab s={s} />}
          {activeTab === "review" && s.canReview && <ApproveTab s={s} />}
          {activeTab === "rating" && <RatingTab s={s} />}
          {activeTab === "members" && <MembersTab s={s} />}
        </>
      )}
    </div>
  );
}
