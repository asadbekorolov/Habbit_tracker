// Guruh — "A'zolar": qatorni bosish → amallar oynasi (yozuvli tugmalar,
// oqibatini tushuntiruvchi tasdiq). Jamoalar — ro'yxat filtri.
import { Crown, Loader2, UserPlus, Shield, ArrowRightLeft, UserMinus, User, ChevronRight, UsersRound, CheckCircle2, ShieldCheck } from "lucide-react";
import { isStarActive } from "../../../../services/db";
import { UserBadge } from "../../../../components/UserBadge";
import { Sheet, sheetBtn } from "../../../../components/Sheet";
import type { GroupDetailState } from "../useGroupDetail";
import { publicName, nameInitials } from "../../../../utils/publicName";
import { TeamsTab } from "./TeamsTab";
import { TrustRow } from "../verify/VerifyParts";
import { JoinRequestsCard, MemberHeatmap } from "../admin/AdminParts";
import { CapacityCard } from "../admin/CapacityCard";
import { SchoolCard } from "../admin/SchoolCard";

function Avatar({ p, size = 40 }: { p: any; size?: number }) {
  return (
    <div className="rounded-full flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden"
      style={{ width: size, height: size, background: p?.avatar_color || "var(--color-emerald-400)", color: "#0B0F17" }}>
      {p?.avatar_url ? <img src={p.avatar_url} alt="" style={{ width: size, height: size }} className="object-cover" /> : nameInitials(publicName(p))}
    </div>
  );
}

export function MembersTab({ s }: { s: GroupDetailState }) {
  const { profile, ownerId, onUserClick, t, members, visibleMembers, subteams, teamFilter, setTeamFilter, isOwner, isAdmin,
    memberActionId, memberSheet, openMemberSheet, closeMemberSheet, memberConfirm, setMemberConfirm,
    handleKickMember, handleToggleCoAdmin, handleTransferOwnership, memberStatsMap, showTeams, setShowTeams, setShowInvite, ratingLimited } = s;

  const target = memberSheet;
  const tp = target?.profiles;
  const targetName = publicName(tp);
  const targetIsOwner = target?.user_id === ownerId;
  const targetIsSelf = target?.user_id === profile.id;
  const canManageRole = isOwner && !!target && !targetIsOwner && !targetIsSelf;
  // Co-adminni faqat asosiy sardor chiqaradi (serverda ham tekshiriladi)
  const canKick = isAdmin && !!target && !targetIsOwner && !targetIsSelf && (isOwner || target.role !== "admin");
  const busy = !!target && memberActionId === target.user_id;

  return (
    <div className="flex flex-col gap-3">
      <CapacityCard s={s} />
      <SchoolCard s={s} />
      <JoinRequestsCard s={s} />
      {/* Jamoalar — filtr */}
      {(subteams.length > 0 || isAdmin) && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" style={{ scrollbarWidth: "none" }}>
          {subteams.length > 0 && (
            <>
              <button type="button" onClick={() => setTeamFilter(null)}
                className={`h-10 px-3 rounded-xl text-xs font-medium shrink-0 ${teamFilter === null ? "bg-white/[0.12]" : "bg-white/[0.04]"}`}
                style={{ color: "var(--foreground)" }}>
                {t('groups_all_members')} <span className="font-mono opacity-60">{members.length}</span>
              </button>
              {subteams.map((team: any) => (
                <button key={team.id} type="button" onClick={() => setTeamFilter(team.id)}
                  className={`h-10 px-3 rounded-xl text-xs font-medium shrink-0 ${teamFilter === team.id ? "bg-white/[0.12]" : "bg-white/[0.04]"}`}
                  style={{ color: "var(--foreground)" }}>
                  {team.name} <span className="font-mono opacity-60">{(team.group_subteam_members || []).length}</span>
                </button>
              ))}
            </>
          )}
          {isAdmin && (
            <button type="button" onClick={() => setShowTeams(true)}
              className="h-10 px-3 rounded-xl text-xs font-medium shrink-0 flex items-center gap-1.5 bg-white/[0.04] border border-dashed border-white/15"
              style={{ color: "var(--muted-foreground)" }}>
              <UsersRound size={13} /> {t('groups_manage_teams')}
            </button>
          )}
        </div>
      )}

      {visibleMembers.length === 0 ? (
        <div className="card-surface p-8 flex flex-col items-center gap-2">
          <UserPlus size={28} style={{ color: "var(--muted-foreground)" }} />
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>{t('groups_no_members')}</p>
        </div>
      ) : (
        visibleMembers.map((m: any, i: number) => {
          const p = m.profiles;
          if (!p) return null;
          const isThisOwner = m.user_id === ownerId;
          const isSelf = m.user_id === profile.id;
          const points = memberStatsMap[m.user_id]?.approved || 0;
          return (
            <button key={m.id || i} type="button"
              onClick={() => (isSelf ? onUserClick?.(m.user_id) : openMemberSheet(m.user_id))}
              className="card-surface flex items-center gap-3 p-3.5 text-left w-full">
              <Avatar p={p} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: "var(--foreground)" }}>{publicName(p)}</p>
                  {isSelf && <span className="text-xs shrink-0" style={{ color: "var(--muted-foreground)" }}>{t('lb_you')}</span>}
                  <UserBadge active={isStarActive(p)} size={12} />
                  {isThisOwner ? <Crown size={12} className="text-amber-400 shrink-0" />
                    : m.role === "admin" ? <Shield size={12} className="text-sky-400 shrink-0" /> : null}
                  {isAdmin && s.trustAuto && s.trust[m.user_id]?.trusted && <ShieldCheck size={12} className="text-emerald-400 shrink-0" aria-label={t('groups_trusted')} />}
                </div>
                <p className="text-xs truncate" style={{ color: "var(--muted-foreground)" }}>
                  {isThisOwner ? t('groups_role_owner') : m.role === "admin" ? t('groups_role_coadmin') : `@${p.username || ""}`}
                </p>
              </div>
              {(!ratingLimited || isSelf) && (
                <span className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-full shrink-0 bg-emerald-400/10 text-emerald-400"
                  title={t('groups_points_month')}>
                  <CheckCircle2 size={11} /> <span className="font-mono">{points}</span>
                </span>
              )}
              <ChevronRight size={16} className="shrink-0" style={{ color: "var(--muted-foreground)" }} />
            </button>
          );
        })
      )}

      {members.length < 3 && (
        <button type="button" onClick={() => setShowInvite(true)}
          className="card-surface flex items-center gap-3 p-3.5 text-left border-dashed">
          <UserPlus size={18} className="text-emerald-400 shrink-0" />
          <p className="flex-1 text-sm" style={{ color: "var(--foreground)" }}>{t('groups_invite_more')}</p>
          <ChevronRight size={16} style={{ color: "var(--muted-foreground)" }} />
        </button>
      )}

      {/* A'zo amallari */}
      <Sheet
        open={!!target}
        onClose={closeMemberSheet}
        size="sm"
        title={targetName}
        description={targetIsOwner ? t('groups_role_owner') : target?.role === "admin" ? t('groups_role_coadmin') : t('groups_role_member')}
        icon={<User className="w-5 h-5" />}
        tone="neutral"
        footer={memberConfirm ? (
          <div className="flex gap-2">
            <button type="button" onClick={() => setMemberConfirm(null)} disabled={busy} className={sheetBtn.secondary}>
              {t('cancel_short')}
            </button>
            <button type="button" disabled={busy}
              onClick={() => target && (memberConfirm === "kick" ? handleKickMember(target.user_id) : handleTransferOwnership(target.user_id))}
              className={memberConfirm === "kick" ? sheetBtn.danger : sheetBtn.primary}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : memberConfirm === "kick" ? <UserMinus size={15} /> : <ArrowRightLeft size={15} />}
              {memberConfirm === "kick" ? t('groups_kick') : t('groups_transfer_ownership')}
            </button>
          </div>
        ) : undefined}
      >
        {memberConfirm ? (
          <p className="text-sm leading-relaxed" style={{ color: "var(--foreground)" }}>
            {(memberConfirm === "kick" ? t('groups_kick_explain') : t('groups_transfer_explain')).replace('{name}', targetName)}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {isAdmin && target && !s.observers.has(target.user_id) && <MemberHeatmap s={s} userId={target.user_id} />}
            {isAdmin && target && <TrustRow s={s} userId={target.user_id} />}
            {onUserClick && (
              <button type="button" onClick={() => { const id = target?.user_id; closeMemberSheet(); if (id) onUserClick(id); }}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-white/5 text-sm font-medium text-left" style={{ color: "var(--foreground)" }}>
                <User size={16} className="shrink-0" /> {t('groups_view_profile')}
              </button>
            )}

            {canManageRole && (
              <button type="button" disabled={busy}
                onClick={() => target && handleToggleCoAdmin(target.user_id, target.role === "admin" ? "member" : "admin")}
                className="w-full flex items-start gap-3 p-3 rounded-xl bg-white/5 text-left disabled:opacity-60">
                {busy ? <Loader2 size={16} className="animate-spin mt-0.5 shrink-0" /> : <Shield size={16} className="text-sky-400 mt-0.5 shrink-0" />}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium" style={{ color: "var(--foreground)" }}>
                    {target?.role === "admin" ? t('groups_demote') : t('groups_promote')}
                  </span>
                  <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{t('groups_coadmin_explain')}</span>
                </span>
              </button>
            )}

            {canManageRole && (
              <button type="button" disabled={busy} onClick={() => setMemberConfirm("transfer")}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-white/5 text-sm font-medium text-left" style={{ color: "var(--foreground)" }}>
                <ArrowRightLeft size={16} className="text-amber-400 shrink-0" /> {t('groups_transfer_ownership')}
              </button>
            )}

            {canKick && (
              <button type="button" disabled={busy} onClick={() => setMemberConfirm("kick")}
                className="w-full flex items-center gap-3 p-3 rounded-xl text-sm font-medium text-left"
                style={{ background: "rgba(248,113,113,0.08)", color: "#F87171", border: "1px solid rgba(248,113,113,0.2)" }}>
                <UserMinus size={16} className="shrink-0" /> {t('groups_kick')}
              </button>
            )}
          </div>
        )}
      </Sheet>

      {/* Jamoalarni boshqarish (sardor) */}
      <Sheet
        open={showTeams}
        onClose={() => setShowTeams(false)}
        title={t('groups_tab_teams')}
        description={t('groups_create_teams_desc')}
        icon={<UsersRound className="w-5 h-5" />}
      >
        <TeamsTab s={s} />
      </Sheet>
    </div>
  );
}
