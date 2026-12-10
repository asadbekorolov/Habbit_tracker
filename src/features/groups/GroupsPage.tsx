import { useState, useEffect, useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { useQueryClient } from "@tanstack/react-query";
import { useMyGroupsQuery, queryKeys } from "../../hooks/queries";
import { motion } from "framer-motion";
import { useLang } from "../../store/LangContext";
import { Users, Plus, LogIn, Crown, Loader2, ChevronRight, AlertTriangle, RotateCw, ArrowLeft, GraduationCap, HeartHandshake, School } from "lucide-react";
import { createGroup, joinGroup, setGroupKind } from "../../services/db";
import { toast } from "sonner";
import { trackEvent } from "../../utils/analytics";
import { useProfile } from "../../store/UserContext";
import { Sheet, sheetBtn } from "../../components/Sheet";
import { GroupsPageProps, parseDetailTab } from "./groupsShared";
import { GroupDetail } from "./detail/GroupDetail";
import { navHistory } from "../../services/navHistory";
import { popBack } from "../../utils/navStack";
import { normalizeGroupCode, PENDING_GROUP_INVITE_EVENT, takePendingGroupInvite } from "../../utils/groupInvite";
import { friendlyError } from "../../utils/friendlyError";

export function GroupsPage({ onUserClick }: GroupsPageProps) {
  const profile = useProfile();
  const { t } = useLang();
  const navigate = useNavigate();
  const { groupId } = useParams();
  const [searchParams] = useSearchParams();
  const [error, setError] = useState("");

  // Guruhlar ro'yxati — yagona React Query keshi. `setGroups` keshni darhol
  // o'zgartiradi (setQueryData) va serverdan qayta tekshiradi (invalidate).
  const queryClient = useQueryClient();
  const groupsQ = useMyGroupsQuery(profile.id);
  const groups: any[] = groupsQ.data || [];
  const loading = groupsQ.isPending;
  const setGroups = (updater: (prev: any[]) => any[]) => {
    queryClient.setQueryData<any[]>(queryKeys.myGroups(profile.id), (old) => updater(old || []));
    queryClient.invalidateQueries({ queryKey: queryKeys.myGroups(profile.id) });
  };

  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupKind, setNewGroupKind] = useState<"friends" | "class">("friends");
  const [creating, setCreating] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  const openGroup = (id: string) => navigate(`/groups/${id}`);

  // Ro'yxatda yo'q guruhga o'tildi (masalan, so'rov qabul qilingani haqidagi
  // xabardan) — kesh eskirgan bo'lishi mumkin: bir marta qayta yuklaymiz
  const refetchedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!groupId || loading || groupsQ.isFetching || refetchedFor.current === groupId) return;
    if (groups.some((g) => g.id === groupId)) return;
    refetchedFor.current = groupId;
    groupsQ.refetch();
  }, [groupId, loading, groupsQ.isFetching, groups]);

  // Guruhdan ro'yxatga qaytish: tarixda oldingi sahifa ro'yxat bo'lsa —
  // o'sha yozuvga qaytamiz (Android "Orqaga" tarixida takror qolmasin).
  const backToList = () => {
    const { stack, target } = popBack(navHistory.get());
    if (target && target.split("?")[0] === "/groups") navHistory.set(stack);
    navigate("/groups");
  };

  // Taklif havolasi (/g/KOD): a'zo bo'lsa — guruhga, bo'lmasa — kod bilan qo'shilish oynasi
  useEffect(() => {
    if (loading || groupId) return;
    const check = () => {
      const code = takePendingGroupInvite();
      if (!code) return;
      const existing = groups.find((g) => (g.invite_code || "").toUpperCase() === code);
      if (existing) { openGroup(existing.id); return; }
      setJoinCode(code);
      setError("");
      setShowJoin(true);
    };
    check();
    window.addEventListener(PENDING_GROUP_INVITE_EVENT, check);
    return () => window.removeEventListener(PENDING_GROUP_INVITE_EVENT, check);
  }, [loading, groupId, groups.length]);

  async function handleCreate() {
    if (!newGroupName.trim() || creating) return;
    setCreating(true);
    setError("");
    try {
      let group = await createGroup(newGroupName.trim(), profile.id);
      // Sinf (G8): tur alohida RPC bilan (create_group imzosi o'zgarmaydi)
      if (newGroupKind === "class") {
        try {
          const k = await setGroupKind(group.id, "class");
          group = { ...group, kind: k?.kind ?? "class", rating_mode: k?.rating_mode ?? group.rating_mode };
        } catch (e) {
          console.error("setGroupKind", e);
        }
      }
      trackEvent('group_created', { kind: newGroupKind }, profile.id);
      setGroups((prev) => [group, ...prev.filter((g) => g.id !== group.id)]);
      setNewGroupName("");
      setNewGroupKind("friends");
      setShowCreate(false);
      // Darhol guruhga — "Bugun" yorlig'ida boshlash qadamlari kutadi
      openGroup(group.id);
    } catch (e: any) {
      setError(friendlyError(e, t('groups_err_create')));
    } finally {
      setCreating(false);
    }
  }

  async function handleJoin() {
    const code = normalizeGroupCode(joinCode);
    if (!code || joining) return;
    setJoining(true);
    setError("");
    try {
      const res = await joinGroup(code, profile.id);
      if (res.status === "requested") {
        // "So'rov orqali" guruh — sardor tasdiqlagach a'zo bo'ladi (bildirishnoma keladi)
        toast.success(t('groups_join_requested').replace('{name}', res.group?.name || ""));
        setJoinCode("");
        setShowJoin(false);
        return;
      }
      const group = res.group;
      trackEvent('group_joined', {}, profile.id);
      setGroups((prev) => [group, ...prev.filter((g) => g.id !== group.id)]);
      // Guruh odatlari shaxsiy ro'yxatga qo'shildi — darhol ko'rinsin
      queryClient.invalidateQueries({ queryKey: queryKeys.habits(profile.id) });
      setJoinCode("");
      setShowJoin(false);
      openGroup(group.id);
    } catch (e: any) {
      setError(friendlyError(e, t('groups_err_join')));
    } finally {
      setJoining(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    background: "rgba(255,255,255,0.05)",
    border: `1px solid rgba(255,255,255,0.1)`,
    color: "var(--foreground)",
    borderRadius: 10,
    padding: "10px 14px",
    fontSize: 14,
    outline: "none",
    width: "100%",
  };

  // ── Guruh ichi: /groups/:groupId ──
  if (groupId) {
    const group = groups.find((g) => g.id === groupId);
    if (group) {
      return (
        <GroupDetail
          key={group.id}
          profile={profile}
          group={group}
          initialTab={parseDetailTab(searchParams.get("tab"))}
          onBack={backToList}
          onGroupRemoved={(id) => {
            setGroups((prev) => prev.filter((g) => g.id !== id));
            backToList();
          }}
          onGroupUpdated={(patch) => setGroups((prev) => prev.map((g) => (g.id === group.id ? { ...g, ...patch } : g)))}
          inputStyle={inputStyle}
          onUserClick={onUserClick}
        />
      );
    }
    return (
      <div className="max-w-2xl">
        <button type="button" onClick={backToList} aria-label={t('back')}
          className="w-10 h-10 mb-4 flex items-center justify-center rounded-xl bg-white/[0.06]">
          <ArrowLeft size={16} style={{ color: "var(--foreground)" }} />
        </button>
        {loading || groupsQ.isFetching ? (
          <div className="flex items-center justify-center h-48">
            <Loader2 size={22} className="animate-spin" style={{ color: "var(--neon-green)" }} />
          </div>
        ) : (
          <div className="card-surface p-8 flex flex-col items-center gap-3">
            <AlertTriangle size={28} style={{ color: groupsQ.isError ? "var(--coral-red)" : "var(--muted-foreground)" }} />
            <p className="text-sm text-center" style={{ color: "var(--foreground)" }}>
              {groupsQ.isError ? t('groups_err_load') : t('groups_not_found')}
            </p>
            {groupsQ.isError ? (
              <button type="button" onClick={() => groupsQ.refetch()}
                className="flex items-center gap-1.5 px-4 min-h-10 rounded-xl text-sm font-medium bg-white/5" style={{ color: "var(--foreground)" }}>
                <RotateCw size={14} /> {t('retry')}
              </button>
            ) : (
              <button type="button" onClick={backToList}
                className="flex items-center gap-1.5 px-4 min-h-10 rounded-xl text-sm font-medium bg-white/5" style={{ color: "var(--foreground)" }}>
                {t('groups_back_to_list')}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={t('groups_title')}
        subtitle={t('groups_sub')}
        actions={
          <>
            {/* Ota-ona ko'rinishi (G15) */}
            <button
              type="button"
              onClick={() => navigate("/family")}
              aria-label={t('family_title')}
              title={t('family_title')}
              className="w-10 h-10 rounded-2xl bg-slate-900/60 border border-slate-800 text-slate-300 flex items-center justify-center active:scale-95 cursor-pointer"
            >
              <HeartHandshake size={17} />
            </button>
            <button
              type="button"
              onClick={() => { setShowJoin(true); setError(""); }}
              aria-label={t('groups_join')}
              title={t('groups_join')}
              className="w-10 h-10 rounded-2xl bg-slate-900/60 border border-slate-800 text-slate-300 flex items-center justify-center active:scale-95 cursor-pointer"
            >
              <LogIn size={17} />
            </button>
            <button
              type="button"
              onClick={() => { setShowCreate(true); setError(""); }}
              aria-label={t('groups_create')}
              title={t('groups_create')}
              className="w-10 h-10 rounded-2xl bg-emerald-500 text-slate-950 flex items-center justify-center active:scale-95 cursor-pointer"
            >
              <Plus size={18} strokeWidth={2.5} />
            </button>
          </>
        }
      />

      <Sheet
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title={t('groups_create_title')}
        description={t('groups_create_hint')}
        icon={<Plus className="w-5 h-5" />}
        footer={
          <button
            type="button"
            onClick={handleCreate}
            disabled={creating || !newGroupName.trim()}
            className={sheetBtn.primary}
          >
            {creating ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
            {t('create')}
          </button>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="text-[10px] font-black uppercase tracking-widest mb-2 block text-slate-500">{t('groups_name')}</label>
            <input
              className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3.5 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-white transition-all"
              placeholder={t('groups_name_ph')}
              value={newGroupName}
              maxLength={60}
              onChange={(e) => setNewGroupName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()} autoFocus
            />
          </div>
          <div>
            <label className="text-[10px] font-black uppercase tracking-widest mb-2 block text-slate-500">{t('groups_kind')}</label>
            <div className="grid grid-cols-2 gap-2">
              {([
                ["friends", Users, t('groups_kind_friends')],
                ["class", GraduationCap, t('groups_kind_class')],
              ] as const).map(([kind, Icon, label]) => (
                <button key={kind} type="button" onClick={() => setNewGroupKind(kind)} aria-pressed={newGroupKind === kind}
                  className={`h-11 rounded-xl text-sm font-medium flex items-center justify-center gap-2 border ${
                    newGroupKind === kind ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-400" : "bg-white/5 border-white/10 text-slate-300"}`}>
                  <Icon size={15} /> {label}
                </button>
              ))}
            </div>
            <p className="text-[11px] mt-1.5" style={{ color: "var(--muted-foreground)" }}>
              {newGroupKind === "class" ? t('groups_kind_class_desc') : t('groups_kind_friends_desc')}
            </p>
          </div>
        </div>
        {error && <p className="text-xs mt-3 text-rose-500 text-center"><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
      </Sheet>

      <Sheet
        open={showJoin}
        onClose={() => setShowJoin(false)}
        title={t('groups_join_title')}
        description={t('groups_join_hint')}
        icon={<LogIn className="w-5 h-5" />}
        footer={
          <button
            type="button"
            onClick={handleJoin}
            disabled={joining || !normalizeGroupCode(joinCode)}
            className={sheetBtn.primary}
          >
            {joining ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />}
            {t('groups_join')}
          </button>
        }
      >
        <input
          style={{ textTransform: "uppercase", letterSpacing: 4, textAlign: "center" }}
          className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-4 text-2xl font-black font-mono focus:border-emerald-500 outline-none text-white transition-all"
          placeholder="A1B2C3D4" value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))}
          onKeyDown={(e) => e.key === "Enter" && handleJoin()} autoFocus maxLength={12}
          autoCapitalize="characters" autoComplete="off" spellCheck={false} />
        {error && <p className="text-xs mt-3 text-rose-500 text-center"><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>}
      </Sheet>

      {loading && groups.length === 0 ? (
        <div className="flex flex-col gap-4 max-w-2xl animate-pulse">
          <div className="h-28 bg-slate-800/40 rounded-3xl w-full" />
          <div className="h-28 bg-slate-800/40 rounded-3xl w-full" />
        </div>
      ) : groupsQ.isError && groups.length === 0 ? (
        <div className="card-surface p-8 flex flex-col items-center gap-3">
          <AlertTriangle size={28} style={{ color: "var(--coral-red)" }} />
          <p className="text-sm text-center" style={{ color: "var(--foreground)" }}>{t('groups_err_load')}</p>
          <button type="button" onClick={() => groupsQ.refetch()} disabled={groupsQ.isFetching}
            className="flex items-center gap-1.5 px-4 min-h-10 rounded-xl text-sm font-medium bg-white/5 disabled:opacity-60"
            style={{ color: "var(--foreground)" }}>
            {groupsQ.isFetching ? <Loader2 size={14} className="animate-spin" /> : <RotateCw size={14} />} {t('retry')}
          </button>
        </div>
      ) : groups.length === 0 ? (
        <div className="card-surface p-10 flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-2"
            style={{ background: "rgba(255,255,255,0.05)" }}>
            <Users size={28} style={{ color: "var(--muted-foreground)" }} />
          </div>
          <p className="font-semibold text-sm" style={{ color: "var(--foreground)" }}>{t('groups_empty')}</p>
          <p className="text-xs text-center" style={{ color: "var(--muted-foreground)" }}>
            {t('groups_empty_hint')}
          </p>
          <div className="flex gap-3 mt-2">
            <button onClick={() => { setShowJoin(true); setError(""); }}
              className="flex items-center gap-1.5 px-4 min-h-10 rounded-xl text-sm font-medium"
              style={{ background: "rgba(255,255,255,0.06)", color: "var(--foreground)", border: `1px solid rgba(255,255,255,0.1)` }}>
              <LogIn size={14} /> {t('groups_join')}
            </button>
            <button onClick={() => { setShowCreate(true); setError(""); }}
              className="flex items-center gap-1.5 px-4 min-h-10 rounded-xl text-sm font-semibold"
              style={{ background: "var(--neon-green)", color: "#0B0F17" }}>
              <Plus size={14} /> {t('groups_create')}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((group) => {
            const isOwner = group.admin_id === profile.id;
            const adminProfile = group.admin_profile;

            return (
              <motion.div
                whileTap={{ scale: 0.98 }}
                key={group.id}
                role="button"
                tabIndex={0}
                onClick={() => openGroup(group.id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openGroup(group.id); } }}
                className="card-surface cursor-pointer p-5 hover:border-white/[0.14] transition-all group relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-3xl pointer-events-none" />
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 glass border-white/10 shadow-lg relative overflow-hidden"
                    style={{ background: "linear-gradient(135deg, rgb(var(--brand-rgb)/0.1) 0%, rgba(6, 182, 212, 0.2) 100%)" }}>
                    <Users className="w-7 h-7 text-emerald-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-lg text-white truncate">{group.name}</p>
                      {isOwner && <Crown size={16} className="text-amber-400 shrink-0" />}
                    </div>
                    <p className="flex items-center gap-1 mt-1 text-xs text-slate-500 min-w-0">
                      <Crown size={12} className="text-amber-500/80 shrink-0" />
                      <span className="truncate">
                        {isOwner ? t('groups_you_leader') : (adminProfile?.display_name || adminProfile?.username || "")}
                      </span>
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="w-10 h-10 rounded-2xl bg-slate-800/60 border border-slate-700/60 shrink-0 flex items-center justify-center text-emerald-400"
                  >
                    <ChevronRight className="w-5 h-5 stroke-[2.2]" />
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Maktab (G16): sinflar reytingi, maktab kodi */}
      {!(loading && groups.length === 0) && (
        <button type="button" onClick={() => navigate("/school")}
          className="mt-4 w-full card-surface p-3.5 flex items-center gap-3 text-left active:scale-[0.99] transition-transform">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-sky-400/10 text-sky-400"><School size={18} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{t('school_title')}</span>
            <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>{t('school_entry_sub')}</span>
          </span>
          <ChevronRight size={18} className="shrink-0" style={{ color: "var(--muted-foreground)" }} />
        </button>
      )}
    </div>
  );
}
