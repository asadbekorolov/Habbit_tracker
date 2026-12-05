// Guruh tafsilotlari — holat va mantiq (UI'dan ajratilgan).
import { useState, useEffect, useRef } from "react";
import { useLang } from "../../../store/LangContext";
import { Users, Trophy, CheckCircle2, Clock, BarChart3, ShieldCheck, AlertCircle, UsersRound, Target, Zap, Sparkles, Flame, Rocket, Gem, Star, Crown, Shield, Heart, Mountain } from "lucide-react";
import { tashkentTodayAnchor, toDateStr, getTashkentToday, diffDays } from "../../../utils/date";
import { getGroupMembers, getGroupHabits, deleteGroupHabit, getGroupLeaderboard, logGroupHabit, getTodayGroupLogs, getMyRecentGroupRejections, getPendingGroupApprovals, approveGroupLog, rejectGroupLog, getGroupMembersMonthlyStats, updateGroupTelegramLink, getGroupSubteams, createSubteam, addSubteamMember, removeSubteamMember, deleteSubteam, leaveGroup, kickMember, deleteGroup, setGroupMemberRole, transferGroupOwnership } from "../../../services/db";
import { supabase } from "../../../services/supabase";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../../../hooks/queries";
import { toast } from "sonner";
import { copyText, shareImage } from "../../../utils/share";
import { getPosterFontCSS } from "../../../utils/posterFonts";
import type { Profile } from "../../../services/supabase";
import { postApi } from "../../../services/apiClient";
import { DetailTab, LogState, DATE_LOCALE } from "../groupsShared";
import { publicName, nameInitials } from "../../../utils/publicName";
import { unitLabel as formatUnit } from "../../../utils/habitUnit";

export function useGroupDetail({ profile, group, onBack, onGroupRemoved, inputStyle, onUserClick
}: { profile: Profile; group: any; onBack: () => void;
  onGroupRemoved: (groupId: string) => void;
  inputStyle: React.CSSProperties;
  onUserClick?: (userId: string) => void;
}) {
  const { t, lang } = useLang();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<DetailTab>("habits");
  const [members, setMembers] = useState<any[]>([]);
  const [habits, setHabits] = useState<any[]>([]);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [todayLogs, setTodayLogs] = useState<Record<string, LogState>>({});
  const [recentRejections, setRecentRejections] = useState<any[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<any[]>([]);
  const [approvingIds, setApprovingIds] = useState<Set<string>>(new Set());
  const [monthlyStats, setMonthlyStats] = useState<any[]>([]);
  const [subteams, setSubteams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const statsRef = useRef<HTMLDivElement>(null);

  // Subteam state
  const [showCreateTeam, setShowCreateTeam] = useState(false);
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamEmoji, setNewTeamEmoji] = useState("Zap");
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [managingTeam, setManagingTeam] = useState<any | null>(null);
  const [managingSelected, setManagingSelected] = useState<Set<string>>(new Set());
  const [savingTeamMembers, setSavingTeamMembers] = useState(false);
  const [deletingTeam, setDeletingTeam] = useState<string | null>(null);

  // Telegram group link
  const [tgLink, setTgLink] = useState<string>(group.telegram_link || "");
  const [showTgEdit, setShowTgEdit] = useState(false);
  const [tgInput, setTgInput] = useState("");
  const [savingTg, setSavingTg] = useState(false);

  // Proof modal
  const [proofHabitId, setProofHabitId] = useState<string | null>(null);
  const [proofNote, setProofNote] = useState("");
  const [proofCount, setProofCount] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Reject modal
  const [rejectLogId, setRejectLogId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);

  const [showAddHabit, setShowAddHabit] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);

  // Egalik topshirilsa prop'ni o'zgartirmaymiz — mahalliy holat
  const [ownerId, setOwnerId] = useState<string>(group.admin_id);
  const isOwner = ownerId === profile.id;
  const myMembership = members.find((m: any) => m.user_id === profile.id);
  const isAdmin = isOwner || myMembership?.role === 'admin';

  // Guruh sozlamalari (chiqish / o'chirish) + a'zolikni boshqarish
  const [showSettings, setShowSettings] = useState(false);
  const [leaveError, setLeaveError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [memberActionId, setMemberActionId] = useState<string | null>(null);
  const [transferTargetId, setTransferTargetId] = useState<string | null>(null);

  useEffect(() => { loadAll(); }, [group.id]);

  // Real-time sync: a'zo odat bajarganda/tasdiqlanganda yoki
  // qo'shilganda/chiqib ketganda barcha ochiq oynalarda darhol
  // yangilanishi uchun — faqat ta'sirlangan qismlarni qayta yuklaymiz,
  // to'liq loadAll() emas (yengilroq va boshqa mahalliy state'ni
  // buzmaydi, masalan ochiq modallar).
  useEffect(() => {
    const channel = supabase
      .channel('group:' + group.id)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_habit_logs', filter: `group_id=eq.${group.id}` },
        async () => {
          getGroupLeaderboard(group.id).then((lb) => setLeaderboard(lb || [])).catch(() => {});
          // A'zo o'z logi tasdiqlangani/rad etilganini darhol ko'radi
          getTodayGroupLogs(group.id, profile.id).then((logs) => setTodayLogs(toLogMap(logs || []))).catch(() => {});
          getMyRecentGroupRejections(group.id, profile.id).then((r) => setRecentRejections(r || [])).catch(() => {});
          if (isAdmin) {
            getPendingGroupApprovals(group.id).then((p) => setPendingApprovals(p || [])).catch(() => {});
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_members', filter: `group_id=eq.${group.id}` },
        () => {
          getGroupMembers(group.id).then((mem) => setMembers(mem || [])).catch(() => {});
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [group.id, isAdmin]);

  function toLogMap(logs: any[]): Record<string, LogState> {
    const logMap: Record<string, LogState> = {};
    for (const l of logs) {
      logMap[l.group_habit_id] = {
        id: l.id,
        completed: l.completed,
        status: l.approval_status || "auto",
        proofNote: l.proof_note || "",
        rejectReason: l.reject_reason || "",
      };
    }
    return logMap;
  }

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    // allSettled — bitta so'rov (masalan oylik statistika) xato bersa ham,
    // qolganlari (a'zolar, odatlar...) bo'sh holatga tushib qolmasin.
    // Texnik tafsilot faqat konsolda; foydalanuvchiga — tushunarli matn va
    // "Qayta urinish" tugmasi.
    const [memR, habR, lbR, logsR, rejR, statsR, teamsR] = await Promise.allSettled([
      getGroupMembers(group.id),
      getGroupHabits(group.id),
      getGroupLeaderboard(group.id),
      getTodayGroupLogs(group.id, profile.id),
      getMyRecentGroupRejections(group.id, profile.id),
      getGroupMembersMonthlyStats(group.id),
      getGroupSubteams(group.id),
    ]);

    let failed = false;
    const unwrap = <T,>(r: PromiseSettledResult<T>, label: string, fallback: T): T => {
      if (r.status === "fulfilled") return r.value ?? fallback;
      console.error(`GroupDetail loadAll: ${label} failed`, r.reason);
      failed = true;
      return fallback;
    };

    const mem = unwrap(memR, "members", [] as any[]);
    setMembers(mem);
    setHabits(unwrap(habR, "habits", []));
    setLeaderboard(unwrap(lbR, "leaderboard", []));
    setMonthlyStats(unwrap(statsR, "stats", []));
    setSubteams(unwrap(teamsR, "teams", []));
    setTodayLogs(toLogMap(unwrap(logsR, "logs", [] as any[])));
    setRecentRejections(unwrap(rejR, "rejections", [] as any[]));

    // Co-admin a'zolar ro'yxati kelgandan keyin aniqlanadi — tasdiqlar
    // ro'yxatini shundan keyin so'raymiz (avval co-admin "0" ko'rardi).
    const amAdmin = isOwner || mem.some((m: any) => m.user_id === profile.id && m.role === "admin");
    if (amAdmin) {
      try {
        setPendingApprovals((await getPendingGroupApprovals(group.id)) || []);
      } catch (e) {
        console.error("GroupDetail loadAll: approvals failed", e);
        failed = true;
      }
    } else {
      setPendingApprovals([]);
    }

    if (failed) setLoadError(t('groups_err_load_data'));
    setLoading(false);
  }

  // Server xato kodlari — tushunarli matnga
  type TKey = Parameters<typeof t>[0];
  function errText(e: any, fallbackKey: TKey = 'groups_err_generic'): string {
    const msg: string = e?.message || "";
    const codes: Record<string, TKey> = {
      only_owner_can_kick_admin: 'groups_err_only_owner_kick_admin',
      cannot_kick_owner: 'groups_err_cannot_kick_owner',
      not_group_admin: 'groups_err_not_admin',
      not_member: 'groups_err_not_member',
      invalid_link: 'groups_err_invalid_tg_link',
    };
    for (const [code, key] of Object.entries(codes)) if (msg.includes(code)) return t(key);
    return msg || t(fallbackKey);
  }

  // Guruh odati qo'shilganda/o'chirilganda shaxsiy odatlar ro'yxati ham yangilansin
  function refreshPersonalHabits() {
    queryClient.invalidateQueries({ queryKey: queryKeys.habits(profile.id) });
  }

  async function submitHabit() {
    if (!proofHabitId) return;
    setSubmitting(true);
    try {
      const reps = Math.max(1, proofCount || 1);
      const log = await logGroupHabit(proofHabitId, group.id, profile.id, true, reps, proofNote);
      setTodayLogs((prev) => ({
        ...prev,
        // Sardor/co-admin logi serverda darhol tasdiqlanadi ('auto')
        [proofHabitId]: { id: log.id, completed: true, status: log.approval_status === "auto" ? "auto" : "pending", proofNote, rejectReason: "" },
      }));
      if (log.approval_status === "auto") {
        postApi('/api/notify-group', { log_id: log.id }).catch(() => {});
        getGroupLeaderboard(group.id).then((lb) => setLeaderboard(lb || [])).catch(() => {});
      }
      setProofHabitId(null);
      setProofNote("");
      setProofCount(1);
      if (isAdmin) {
        const updated = await getPendingGroupApprovals(group.id);
        setPendingApprovals(updated || []);
      }
    } catch (e: any) {
      setError(e.message || t('groups_err_generic'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApprove(logId: string) {
    // Ikki marta bosilsa — ikkinchisi e'tiborsiz (ikki xabar ketmasin)
    if (approvingIds.has(logId)) return;
    setApprovingIds((prev) => new Set(prev).add(logId));
    setError("");
    try {
      await approveGroupLog(logId);
      setPendingApprovals((prev) => prev.filter((p) => p.id !== logId));
      // Xabar matni serverda log bo'yicha tuziladi (bitta log — bitta xabar)
      postApi('/api/notify-group', { log_id: logId }).catch(() => {});
      getGroupLeaderboard(group.id).then((lb) => setLeaderboard(lb || [])).catch(() => {});
    } catch (e: any) {
      toast.error(errText(e));
    } finally {
      setApprovingIds((prev) => { const n = new Set(prev); n.delete(logId); return n; });
    }
  }

  async function handleRejectSubmit() {
    if (!rejectLogId) return;
    setRejecting(true);
    setError("");
    try {
      await rejectGroupLog(rejectLogId, rejectReason);
      setPendingApprovals((prev) => prev.filter((p) => p.id !== rejectLogId));
      setRejectLogId(null);
      setRejectReason("");
    } catch (e: any) {
      setError(e.message || t('groups_err_generic'));
    } finally {
      setRejecting(false);
    }
  }

  function resetHabitForm() {
    setEditingHabitId(null);
    setShowAddHabit(false);
  }

  function openEditHabit(h: any) {
    setEditingHabitId(h.id);
    setError("");
    setShowAddHabit(true);
  }

  async function handleDeleteHabit(habitId: string) {
    setError("");
    try {
      await deleteGroupHabit(habitId);
      setHabits((prev) => prev.filter((h) => h.id !== habitId));
      refreshPersonalHabits();
    } catch (e: any) {
      toast.error(errText(e));
    }
  }

  async function handleLeaveGroup() {
    setLeaving(true);
    setLeaveError("");
    try {
      await leaveGroup(group.id);
      onGroupRemoved(group.id);
    } catch (e: any) {
      setLeaveError(e.message?.includes("owner_must_transfer") ? t('groups_err_owner_must_transfer') : (e.message || t('groups_err_generic')));
      setLeaving(false);
    }
  }

  async function handleDeleteGroup() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setDeletingGroup(true);
    setLeaveError("");
    try {
      await deleteGroup(group.id);
      onGroupRemoved(group.id);
    } catch (e: any) {
      setLeaveError(e.message || t('groups_err_generic'));
      setDeletingGroup(false);
    }
  }

  async function handleKickMember(userId: string) {
    setMemberActionId(userId);
    setError("");
    try {
      await kickMember(group.id, userId);
      setMembers((prev) => prev.filter((m: any) => m.user_id !== userId));
    } catch (e: any) {
      toast.error(errText(e));
    } finally {
      setMemberActionId(null);
    }
  }

  async function handleToggleCoAdmin(userId: string, nextRole: "admin" | "member") {
    setMemberActionId(userId);
    setError("");
    try {
      await setGroupMemberRole(group.id, userId, nextRole);
      setMembers((prev) => prev.map((m: any) => m.user_id === userId ? { ...m, role: nextRole } : m));
    } catch (e: any) {
      toast.error(errText(e));
    } finally {
      setMemberActionId(null);
    }
  }

  async function handleTransferOwnership(userId: string) {
    setMemberActionId(userId);
    setError("");
    try {
      await transferGroupOwnership(group.id, userId);
      setOwnerId(userId);
      setMembers((prev) => prev.map((m: any) => m.user_id === userId ? { ...m, role: "admin" } : m));
      setTransferTargetId(null);
      // Serverdagi rollarni qayta o'qiymiz va ro'yxatdagi toj belgisini yangilaymiz
      getGroupMembers(group.id).then((mem) => setMembers(mem || [])).catch(() => {});
      queryClient.invalidateQueries({ queryKey: queryKeys.myGroups(profile.id) });
    } catch (e: any) {
      toast.error(errText(e));
    } finally {
      setMemberActionId(null);
    }
  }

  async function handleCreateTeam() {
    if (!newTeamName.trim()) return;
    setCreatingTeam(true);
    try {
      const team = await createSubteam(group.id, newTeamName.trim(), newTeamEmoji, profile.id);
      setSubteams((prev) => [...prev, { ...team, group_subteam_members: [] }]);
      setNewTeamName("");
      setNewTeamEmoji("Zap");
      setShowCreateTeam(false);
    } catch (e: any) {
      setError(e.message || t('groups_err_create_team'));
    } finally {
      setCreatingTeam(false);
    }
  }

  function openManageTeam(team: any) {
    const currentIds = new Set<string>(
      (team.group_subteam_members || []).map((m: any) => m.user_id)
    );
    setManagingSelected(currentIds);
    setManagingTeam(team);
    setError("");
  }

  async function handleSaveTeamMembers() {
    if (!managingTeam) return;
    setSavingTeamMembers(true);
    try {
      const currentIds = new Set<string>(
        (managingTeam.group_subteam_members || []).map((m: any) => m.user_id)
      );
      const toAdd = [...managingSelected].filter((id) => !currentIds.has(id));
      const toRemove = [...currentIds].filter((id) => !managingSelected.has(id));
      // allSettled: biri xato bersa ham qolganlari tugaydi, ro'yxat esa
      // serverdagi haqiqiy holatga qaytadi (qisman saqlanish ko'rinadi)
      const results = await Promise.allSettled([
        ...toAdd.map((uid) => addSubteamMember(managingTeam.id, uid)),
        ...toRemove.map((uid) => removeSubteamMember(managingTeam.id, uid)),
      ]);
      const refreshed = await getGroupSubteams(group.id);
      setSubteams(refreshed || []);
      if (results.some((r) => r.status === "rejected")) {
        const fresh = (refreshed || []).find((x: any) => x.id === managingTeam.id);
        if (fresh) {
          setManagingTeam(fresh);
          setManagingSelected(new Set((fresh.group_subteam_members || []).map((m: any) => m.user_id)));
        }
        setError(t('groups_err_team_partial'));
        return;
      }
      setManagingTeam(null);
    } catch (e: any) {
      setError(e.message || t('groups_err_save'));
    } finally {
      setSavingTeamMembers(false);
    }
  }

  async function handleDeleteTeam(teamId: string) {
    setDeletingTeam(teamId);
    setError("");
    try {
      await deleteSubteam(teamId);
      setSubteams((prev) => prev.filter((t) => t.id !== teamId));
    } catch (e: any) {
      toast.error(errText(e));
    } finally {
      setDeletingTeam(null);
    }
  }

  async function copyInviteCode() {
    if (!(await copyText(group.invite_code || ""))) {
      toast.error(t('groups_copy_failed'));
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // Statistika rasmi: html-to-image (oklch ranglarini brauzer o'zi chizadi;
  // html2canvas ularni o'qiy olmasdi) + Android ulashish oynasi (WebView'da
  // <a download> ishlamaydi).
  async function handleDownloadStats() {
    if (!statsRef.current || downloading) return;
    setDownloading(true);
    try {
      const { toPng } = await import("html-to-image");
      const fontEmbedCSS = await getPosterFontCSS();
      const png = await Promise.race([
        toPng(statsRef.current, {
          // Rasm foni — foydalanuvchi tanlagan ilova foni (karta shaffof)
          backgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--app-bg").trim() || "#0D1117",
          pixelRatio: 2,
          cacheBust: false,
          ...(fontEmbedCSS ? { fontEmbedCSS } : { skipFonts: true }),
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 15000)),
      ]);
      const monthLabel = tashkentTodayAnchor().toLocaleDateString(DATE_LOCALE[lang] || "uz-UZ", { month: "long", year: "numeric" });
      const safeName = `${group.name}-${monthLabel}`.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 60);
      const r = await shareImage(png, {
        fileName: `${safeName || "group-stats"}.png`,
        title: group.name,
        text: `${group.name} — ${monthLabel}`,
        dialogTitle: t('groups_download_btn'),
      });
      if (r === "saved") toast.success(t('share_saved'));
      else if (r === "failed") toast.error(t('groups_stats_export_failed'));
    } catch (e) {
      console.error("handleDownloadStats", e);
      toast.error(t('groups_stats_export_failed'));
    } finally {
      setDownloading(false);
    }
  }

  async function handleSaveTgLink() {
    setSavingTg(true);
    setError("");
    try {
      const saved = await updateGroupTelegramLink(group.id, tgInput.trim() || null);
      setTgLink(saved || "");
      setShowTgEdit(false);
      toast.success(t('groups_tg_saved'));
    } catch (e: any) {
      setError(errText(e));
    } finally {
      setSavingTg(false);
    }
  }

  const tabs = [
    { id: "habits" as DetailTab, label: t('groups_tab_habits'), icon: CheckCircle2 },
    { id: "members" as DetailTab, label: t('groups_tab_members'), icon: Users },
    { id: "leaderboard" as DetailTab, label: t('groups_tab_rating'), icon: Trophy },
    { id: "teams" as DetailTab, label: t('groups_tab_teams'), icon: UsersRound },
    { id: "stats" as DetailTab, label: t('groups_tab_analytics'), icon: BarChart3 },
    ...(isAdmin ? [{ id: "approve" as DetailTab, label: `${t('groups_tab_approve')}${pendingApprovals.length > 0 ? ` (${pendingApprovals.length})` : ""}`, icon: ShieldCheck }] : []),
  ];

  // Jamoa belgisi: ikonka nomi. Eski jamoalarda bazada emoji saqlangan —
  // ular ham shu xarita orqali ikonkaga aylanadi (kalitlar unicode escape).
  const EMOJI_MAP: Record<string, any> = {
    Zap, Flame, Trophy, Rocket, Gem, Star, Target, Crown, Shield, Heart, Sparkles, Mountain,
    '\u{1F525}': Flame,
    '\u{1F3C6}': Trophy,
    '\u{1F680}': Rocket,
    '\u{1F48E}': Gem,
    '\u{1F31F}': Star,
    '\u{1F3AF}': Target,
    '\u26A1': Zap,
  };
  const TEAM_ICON_NAMES = ['Zap', 'Flame', 'Trophy', 'Rocket', 'Gem', 'Star', 'Target', 'Crown', 'Shield', 'Heart', 'Sparkles', 'Mountain'];

  // Bazadagi standart birliklar ("daqiqa", "ta") ilova tomonidan yoziladi —
  // ko'rsatishda tanlangan tilga o'giramiz; foydalanuvchi kiritgani o'zgarmaydi.
  const unitLabel = (unit?: string | null): string => formatUnit(t, unit);

  function statusIcon(state?: LogState) {
    if (!state || !state.completed) return null;
    if (state.status === "approved" || state.status === "auto") return <CheckCircle2 size={22} style={{ color: "var(--color-emerald-400)" }} />;
    if (state.status === "pending") return <Clock size={22} style={{ color: "#FBBF24" }} />;
    if (state.status === "rejected") return <AlertCircle size={22} style={{ color: "#F87171" }} />;
    return null;
  }

  function statusBg(state?: LogState): string {
    if (!state || !state.completed) return "";
    if (state.status === "approved" || state.status === "auto") return "rgb(var(--brand-light-rgb) / 0.06)";
    if (state.status === "pending") return "rgba(251,191,36,0.06)";
    if (state.status === "rejected") return "rgba(248,113,113,0.06)";
    return "";
  }

  function statusBorder(state?: LogState): string {
    if (!state || !state.completed) return "";
    if (state.status === "approved" || state.status === "auto") return "1px solid rgb(var(--brand-light-rgb) / 0.3)";
    if (state.status === "pending") return "1px solid rgba(251,191,36,0.3)";
    if (state.status === "rejected") return "1px solid rgba(248,113,113,0.3)";
    return "";
  }

  // Statistika faqat hozirgi a'zolar bo'yicha (chiqarilganlar "5/4" qilmasin)
  const memberIds = new Set(members.map((m: any) => m.user_id));
  const statsRows = members.length > 0 ? monthlyStats.filter((r) => memberIds.has(r.user_id)) : monthlyStats;

  // Monthly stats by member
  const memberStatsMap: Record<string, { name: string; color: string; avatarUrl: string | null; approved: number; pending: number; rejected: number; total: number }> = {};
  for (const row of statsRows) {
    if (!row.user_id) continue;
    if (!memberStatsMap[row.user_id]) {
      memberStatsMap[row.user_id] = {
        name: publicName(row.profiles),
        color: row.profiles?.avatar_color || "var(--color-emerald-400)",
        avatarUrl: row.profiles?.avatar_url || null,
        approved: 0, pending: 0, rejected: 0, total: 0,
      };
    }
    memberStatsMap[row.user_id].total++;
    if (row.approval_status === "approved" || row.approval_status === "auto") memberStatsMap[row.user_id].approved++;
    else if (row.approval_status === "pending") memberStatsMap[row.user_id].pending++;
    else if (row.approval_status === "rejected") memberStatsMap[row.user_id].rejected++;
  }
  const rankedMemberStats = Object.entries(memberStatsMap).sort((a, b) => b[1].approved - a[1].approved);

  // Kunlik trend: shu oy boshidan buguni gacha, guruh bo'yicha tasdiqlangan
  // (approved/auto) loglar soni — bo'sh kunlar ham 0 bilan chizilishi uchun
  // to'liq sana ro'yxati generatsiya qilinadi (faqat log bo'lgan kunlar emas).
  const uzMonthsShort = t('grp_months_short').split(",");
  const nowForStats = tashkentTodayAnchor();
  const daysElapsed = nowForStats.getDate();
  const dailyTrendMap: Record<string, number> = {};
  for (const row of statsRows) {
    if (row.approval_status === "approved" || row.approval_status === "auto") {
      dailyTrendMap[row.log_date] = (dailyTrendMap[row.log_date] || 0) + 1;
    }
  }
  const dailyTrend = Array.from({ length: daysElapsed }, (_, i) => {
    const d = new Date(nowForStats.getFullYear(), nowForStats.getMonth(), i + 1);
    const ds = toDateStr(d);
    return { label: `${d.getDate()} ${uzMonthsShort[d.getMonth()]}`, count: dailyTrendMap[ds] || 0 };
  });

  // Odat kesimida statistika — qaysi guruh odati eng ko'p bajarilyapti
  const habitStatsMap: Record<string, { name: string; emoji: string; approved: number; participants: Set<string> }> = {};
  for (const row of statsRows) {
    if (!row.group_habit_id) continue;
    if (!habitStatsMap[row.group_habit_id]) {
      habitStatsMap[row.group_habit_id] = {
        name: row.group_habits?.name || "?",
        emoji: row.group_habits?.emoji || "Target",
        approved: 0,
        participants: new Set(),
      };
    }
    if (row.approval_status === "approved" || row.approval_status === "auto") {
      habitStatsMap[row.group_habit_id].approved++;
      habitStatsMap[row.group_habit_id].participants.add(row.user_id);
    }
  }
  const habitBreakdown = Object.values(habitStatsMap)
    .map((h) => ({ name: h.name, emoji: h.emoji, approved: h.approved, participants: h.participants.size }))
    .sort((a, b) => b.approved - a.approved);
  const maxHabitApproved = Math.max(1, ...habitBreakdown.map((h) => h.approved));

  // Umumiy guruh KPI'lari
  const totalApprovedMonth = Object.values(dailyTrendMap).reduce((s, v) => s + v, 0);
  const activeMembersCount = new Set(
    statsRows.filter((r) => r.approval_status === "approved" || r.approval_status === "auto").map((r) => r.user_id)
  ).size;
  const pendingCount = statsRows.filter((r) => r.approval_status === "pending").length;

  // Guruh foizi: har (odat, a'zo) juftligi uchun faqat ikkalasi ham mavjud
  // bo'lgan kunlar hisoblanadi — oy o'rtasida qo'shilgan odat yoki a'zo
  // foizni nohaq tushirmasin. Surat — faqat hozirgi (arxivlanmagan) odatlar.
  const todayStr = getTashkentToday();
  const monthStartStr = toDateStr(new Date(nowForStats.getFullYear(), nowForStats.getMonth(), 1));
  const startOf = (ts?: string | null) => {
    const d = ts ? getTashkentToday(new Date(ts)) : monthStartStr;
    return d > monthStartStr ? d : monthStartStr;
  };
  let maxPossibleCompletions = 0;
  for (const h of habits) {
    for (const m of members) {
      const from = [startOf(h.created_at), startOf(m.joined_at)].sort()[1];
      if (from <= todayStr) maxPossibleCompletions += diffDays(from, todayStr) + 1;
    }
  }
  const habitIds = new Set(habits.map((h: any) => h.id));
  const approvedForAvg = statsRows.filter((r) =>
    (r.approval_status === "approved" || r.approval_status === "auto") && habitIds.has(r.group_habit_id)
  ).length;
  const groupAvgPct = maxPossibleCompletions > 0
    ? Math.min(100, Math.round((approvedForAvg / maxPossibleCompletions) * 100))
    : 0;

  return {
    profile,
    group,
    onBack,
    onGroupRemoved,
    inputStyle,
    onUserClick,
    t,
    lang,
    activeTab,
    setActiveTab,
    members,
    setMembers,
    habits,
    setHabits,
    leaderboard,
    setLeaderboard,
    todayLogs,
    setTodayLogs,
    pendingApprovals,
    setPendingApprovals,
    approvingIds,
    recentRejections,
    ownerId,
    refreshPersonalHabits,
    monthlyStats,
    setMonthlyStats,
    subteams,
    setSubteams,
    loading,
    setLoading,
    error,
    setError,
    loadError,
    setLoadError,
    copied,
    setCopied,
    downloading,
    setDownloading,
    statsRef,
    showCreateTeam,
    setShowCreateTeam,
    newTeamName,
    setNewTeamName,
    newTeamEmoji,
    setNewTeamEmoji,
    creatingTeam,
    setCreatingTeam,
    managingTeam,
    setManagingTeam,
    managingSelected,
    setManagingSelected,
    savingTeamMembers,
    setSavingTeamMembers,
    deletingTeam,
    setDeletingTeam,
    tgLink,
    setTgLink,
    showTgEdit,
    setShowTgEdit,
    tgInput,
    setTgInput,
    savingTg,
    setSavingTg,
    proofHabitId,
    setProofHabitId,
    proofNote,
    setProofNote,
    proofCount,
    setProofCount,
    submitting,
    setSubmitting,
    rejectLogId,
    setRejectLogId,
    rejectReason,
    setRejectReason,
    rejecting,
    setRejecting,
    showAddHabit,
    setShowAddHabit,
    editingHabitId,
    setEditingHabitId,
    isOwner,
    myMembership,
    isAdmin,
    showSettings,
    setShowSettings,
    leaveError,
    setLeaveError,
    leaving,
    setLeaving,
    confirmDelete,
    setConfirmDelete,
    deletingGroup,
    setDeletingGroup,
    memberActionId,
    setMemberActionId,
    transferTargetId,
    setTransferTargetId,
    loadAll,
    submitHabit,
    handleApprove,
    handleRejectSubmit,
    resetHabitForm,
    openEditHabit,
    handleDeleteHabit,
    handleLeaveGroup,
    handleDeleteGroup,
    handleKickMember,
    handleToggleCoAdmin,
    handleTransferOwnership,
    handleCreateTeam,
    openManageTeam,
    handleSaveTeamMembers,
    handleDeleteTeam,
    copyInviteCode,
    handleDownloadStats,
    handleSaveTgLink,
    tabs,
    EMOJI_MAP,
    TEAM_ICON_NAMES,
    unitLabel,
    statusIcon,
    statusBg,
    statusBorder,
    memberStatsMap,
    rankedMemberStats,
    uzMonthsShort,
    nowForStats,
    daysElapsed,
    dailyTrendMap,
    dailyTrend,
    habitStatsMap,
    habitBreakdown,
    maxHabitApproved,
    totalApprovedMonth,
    activeMembersCount,
    pendingCount,
    maxPossibleCompletions,
    groupAvgPct,
  };
}

export type GroupDetailState = ReturnType<typeof useGroupDetail>;
