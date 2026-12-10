// Guruh tafsilotlari — holat va mantiq (UI'dan ajratilgan).
import { useState, useEffect, useRef, useMemo } from "react";
import { useLang } from "../../../store/LangContext";
import { Trophy, CheckCircle2, ShieldCheck, Users, Target, Zap, Sparkles, Flame, Rocket, Gem, Star, Crown, Shield, Heart, Mountain } from "lucide-react";
import { tashkentTodayAnchor, toDateStr, getTashkentToday, diffDays } from "../../../utils/date";
import { getGroupMembers, getGroupHabits, deleteGroupHabit, getGroupScoreLogs, settleGroupWeek, logGroupHabit, getTodayGroupLogs, getMyRecentGroupRejections, getPendingGroupApprovals, approveGroupLog, rejectGroupLog, getGroupMembersMonthlyStats, updateGroupTelegramLink, renameGroup, setGroupKind as setGroupKindRpc, nudgeWaiting, uploadGroupProof, uploadGroupVoice, cleanupOldGroupProofs, getGroupSubteams, createSubteam, addSubteamMember, removeSubteamMember, deleteSubteam, leaveGroup, kickMember, deleteGroup, setGroupMemberRole, transferGroupOwnership, isStarActive, type GroupWeekWinner } from "../../../services/db";
import { supabase } from "../../../services/supabase";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../../../hooks/queries";
import { toast } from "sonner";
import { copyText, shareImage, shareLink } from "../../../utils/share";
import { getPosterFontCSS } from "../../../utils/posterFonts";
import type { Profile } from "../../../services/supabase";
import { postApi } from "../../../services/apiClient";
import { DetailTab, LogState, monthYear } from "../groupsShared";
import { publicName } from "../../../utils/publicName";
import { unitLabel as formatUnit } from "../../../utils/habitUnit";
import { groupInviteLink } from "../../../utils/groupInvite";
import { useGroupSocial } from "./useGroupSocial";
import { useGroupChallenges } from "./useGroupChallenges";
import { useGroupVerify } from "./useGroupVerify";
import { useGroupAdmin } from "./useGroupAdmin";
import { useGroupCompete } from "./useGroupCompete";
import { useGroupComments } from "./useGroupComments";
import { useVoiceRecorder } from "./useVoiceRecorder";
import { normalizeVerifySource } from "../../../utils/autoVerify";
import { visibleRanking } from "../../../utils/groupFeed";
import { isScheduledOn, makeIsOffDay, reviewableItems, normalizeApprovalMode } from "../../../utils/groupSchedule";
import { prepareProofImage } from "../../../utils/proofImage";
import { normalizeGroupKind, observerIds as computeObservers, inactiveMembers, type GroupKind } from "../../../utils/groupKind";
import { periodStart, rankMembers, type RatingPeriod, type ScoreLog } from "../../../utils/groupScore";
import { realtimeTopic } from "../../../utils/realtimeTopic";
import { friendlyError } from "../../../utils/friendlyError";

export type MemberConfirm = "kick" | "transfer" | null;

export function useGroupDetail({ profile, group, initialTab, onBack, onGroupRemoved, onGroupUpdated, inputStyle, onUserClick
}: { profile: Profile; group: any; initialTab?: DetailTab | null; onBack: () => void;
  onGroupRemoved: (groupId: string) => void;
  onGroupUpdated?: (patch: Record<string, any>) => void;
  inputStyle: React.CSSProperties;
  onUserClick?: (userId: string) => void;
}) {
  const { t, lang } = useLang();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab || "today");
  const [rawMembers, setMembers] = useState<any[]>([]);
  const [habits, setHabits] = useState<any[]>([]);
  const [scoreLogs, setScoreLogs] = useState<ScoreLog[]>([]);
  const [weekWinner, setWeekWinner] = useState<GroupWeekWinner | null>(null);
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

  // Reyting davri: hafta / oy / umumiy (bitta ball ta'rifi)
  const [ratingPeriod, setRatingPeriod] = useState<RatingPeriod>("week");

  // Taklif qilish oynasi
  const [showInvite, setShowInvite] = useState(false);

  // Sardor: odatlarni tahrirlash rejimi (tahrirlash/o'chirish tugmalari faqat shunda)
  const [editMode, setEditMode] = useState(false);

  // A'zo amallari oynasi
  const [memberSheetId, setMemberSheetId] = useState<string | null>(null);
  const [memberConfirm, setMemberConfirm] = useState<MemberConfirm>(null);
  const [teamFilter, setTeamFilter] = useState<string | null>(null);
  const [showTeams, setShowTeams] = useState(false);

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

  // Guruh nomini o'zgartirish (sardor / co-admin)
  const [groupName, setGroupName] = useState<string>(group.name || "");
  const [showRename, setShowRename] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [savingName, setSavingName] = useState(false);
  useEffect(() => { setGroupName(group.name || ""); }, [group.name]);

  // Proof modal
  const [proofHabitId, setProofHabitId] = useState<string | null>(null);
  const [proofNote, setProofNote] = useState("");
  const [proofCount, setProofCount] = useState(1);
  // Rasmli isbot: siqilgan JPEG + ko'rish uchun vaqtinchalik havola
  const [proofPhoto, setProofPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Reject modal
  const [rejectLogId, setRejectLogId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);

  const [showAddHabit, setShowAddHabit] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);

  // Guruh turi (G8): sinfda o'quvchilar bir-birining rasmini ko'rmaydi (E9)
  const [groupKind, setGroupKind] = useState<GroupKind>(normalizeGroupKind(group.kind));
  useEffect(() => { setGroupKind(normalizeGroupKind(group.kind)); }, [group.kind]);
  const isClass = groupKind === "class";
  const members = useMemo(() => (isClass
    ? rawMembers.map((m: any) => (m.user_id === profile.id || !m.profiles ? m : { ...m, profiles: { ...m.profiles, avatar_url: null } }))
    : rawMembers), [rawMembers, isClass, profile.id]);
  const [showKind, setShowKind] = useState(false);
  const [savingKind, setSavingKind] = useState(false);
  const [nudgingAll, setNudgingAll] = useState(false);

  // Egalik topshirilsa prop'ni o'zgartirmaymiz — mahalliy holat
  const [ownerId, setOwnerId] = useState<string>(group.admin_id);
  const isOwner = ownerId === profile.id;
  const myMembership = members.find((m: any) => m.user_id === profile.id);
  const isAdmin = isOwner || myMembership?.role === 'admin';
  // Sinfda sardor va co-adminlar — kuzatuvchi (reyting, seriya, turtkida yo'q)
  const observers = useMemo(() => computeObservers(groupKind, members, ownerId), [groupKind, members, ownerId]);
  const isObserver = observers.has(profile.id);
  const participants = useMemo(() => members.filter((m: any) => !observers.has(m.user_id)), [members, observers]);
  const participantIds = useMemo(() => participants.map((m: any) => m.user_id), [participants]);

  // Guruh sozlamalari (chiqish / o'chirish) + a'zolikni boshqarish
  const [showSettings, setShowSettings] = useState(false);
  const [leaveError, setLeaveError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [memberActionId, setMemberActionId] = useState<string | null>(null);

  useEffect(() => { loadAll(); }, [group.id]);

  // Lenta, reaksiyalar, turtki, e'lon, reyting ko'rinishi (G5)
  const social = useGroupSocial({ group, profileId: profile.id, members, participantIds, habits, scoreLogs, isAdmin, t, errText, onGroupUpdated });
  const isOffDay = useMemo(() => makeIsOffDay(habits), [habits]);
  const challenges = useGroupChallenges({ group, members: participants, scoreLogs, isOffDay, t, errText });
  // Avtomatik tekshiruv (G9): ishonch, taymer, Health Connect
  const verify = useGroupVerify({ group, t, errText, onGroupUpdated });
  // Boshqaruv va hisobot (G10): taklif kodi, so'rovlar, ovozsiz, analitika
  const admin = useGroupAdmin({
    group, t, errText, onGroupUpdated, isAdmin, myMembership, participants, habits, groupName, memberCount: members.length,
    reloadMembers: () => { getGroupMembers(group.id).then((mem) => setMembers(mem || [])).catch(() => {}); },
  });
  // Jamoalar musobaqasi, nishonlar, tendensiya (G11)
  const compete = useGroupCompete({ group, t, participants, members, habits, scoreLogs, subteams, ratingPeriod });
  // Izohlar va ovozli isbot (G12)
  const comments = useGroupComments({ group, feed: social.feed, t, errText });
  const voice = useVoiceRecorder();
  const hasPeerHabits = habits.some((h: any) => normalizeApprovalMode(h.approval_mode) === "peer");
  const canReview = isAdmin || hasPeerHabits;
  const canReviewRef = useRef(canReview);
  canReviewRef.current = canReview;
  const socialRef = useRef(social);
  socialRef.current = social;

  // Real-time sync: a'zo odat bajarganda/tasdiqlanganda yoki
  // qo'shilganda/chiqib ketganda barcha ochiq oynalarda darhol
  // yangilanishi uchun — faqat ta'sirlangan qismlarni qayta yuklaymiz.
  // Hodisalar ketma-ket kelsa (masalan sardor 10 ta logni tasdiqlasa) —
  // bitta yangilanishga yig'iladi. Yangi "kutilmoqda" logi ballga ta'sir
  // qilmaydi — butun tarix qayta yuklanmaydi.
  const membersRef = useRef<any[]>([]);
  membersRef.current = members;
  const selfLeavingRef = useRef(false);
  const onGroupRemovedRef = useRef(onGroupRemoved);
  onGroupRemovedRef.current = onGroupRemoved;
  const rtPending = useRef({ logs: false, scores: false, reactions: false, timer: 0 as any });
  useEffect(() => {
    const flush = () => {
      const st = rtPending.current;
      const { logs, scores, reactions } = st;
      st.timer = 0;
      st.logs = st.scores = st.reactions = false;
      if (scores) refreshScores();
      if (logs) socialRef.current.reloadFeed();
      else if (reactions) socialRef.current.reloadReactions();
      if (!logs) return;
      // A'zo o'z logi tasdiqlangani/rad etilganini darhol ko'radi
      getTodayGroupLogs(group.id, profile.id).then((logs) => setTodayLogs(toLogMap(logs || []))).catch(() => {});
      getMyRecentGroupRejections(group.id, profile.id).then((r) => setRecentRejections(r || [])).catch(() => {});
      if (canReviewRef.current) {
        getPendingGroupApprovals(group.id).then((p) => setPendingApprovals(p || [])).catch(() => {});
      }
    };
    const channel = supabase
      .channel(realtimeTopic('group:' + group.id))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_habit_logs', filter: `group_id=eq.${group.id}` },
        (payload: any) => {
          const st = rtPending.current;
          st.logs = true;
          if (payload?.new?.approval_status !== 'pending') st.scores = true;
          if (!st.timer) st.timer = setTimeout(flush, 700);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_log_reactions', filter: `group_id=eq.${group.id}` },
        () => {
          const st = rtPending.current;
          st.reactions = true;
          if (!st.timer) st.timer = setTimeout(flush, 700);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_members', filter: `group_id=eq.${group.id}` },
        () => {
          getGroupMembers(group.id).then((mem) => setMembers(mem || [])).catch(() => {});
        }
      )
      // Chiqarish/chiqish (DELETE) filtr bilan kelmaydi — faqat qator id'si keladi
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'group_members' },
        (payload: any) => {
          const gone = payload?.old?.id;
          if (!gone) return;
          const row = membersRef.current.find((m: any) => m.id === gone);
          if (!row) return;
          if (row.user_id === profile.id) {
            if (selfLeavingRef.current) return; // o'zim chiqyapman
            // Meni chiqarishdi — guruh yopiladi
            toast.info(t('groups_you_were_removed'));
            onGroupRemovedRef.current(group.id);
            return;
          }
          setMembers((prev) => prev.filter((m: any) => m.id !== gone));
        }
      )
      .subscribe();
    return () => {
      const st = rtPending.current;
      if (st.timer) clearTimeout(st.timer);
      st.timer = 0;
      st.logs = st.scores = st.reactions = false;
      supabase.removeChannel(channel);
    };
  }, [group.id]);

  // Ilova kechasi ochiq qolib, ertalab qaytilsa — kechagi belgilar "bugun"
  // bo'lib ko'rinmasin: sana almashganda hammasi qayta yuklanadi.
  const loadedDay = useRef(getTashkentToday());
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const now = getTashkentToday();
      if (now === loadedDay.current) return;
      loadedDay.current = now;
      loadAll();
      socialRef.current.reloadFeed();
      socialRef.current.refreshNudged();
    };
    document.addEventListener("visibilitychange", check);
    const id = window.setInterval(check, 60_000);
    return () => { document.removeEventListener("visibilitychange", check); window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id]);

  function toLogMap(logs: any[]): Record<string, LogState> {
    const logMap: Record<string, LogState> = {};
    for (const l of logs) {
      logMap[l.group_habit_id] = {
        id: l.id,
        completed: l.completed,
        status: l.approval_status || "auto",
        proofNote: l.proof_note || "",
        rejectReason: l.reject_reason || "",
        source: normalizeVerifySource(l.verify_source),
      };
    }
    return logMap;
  }

  function refreshScores() {
    getGroupScoreLogs(group.id).then((l) => setScoreLogs(l || [])).catch(() => {});
    getGroupMembersMonthlyStats(group.id).then((s) => setMonthlyStats(s || [])).catch(() => {});
    verify.refreshTrust();
  }

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    // allSettled — bitta so'rov (masalan oylik statistika) xato bersa ham,
    // qolganlari (a'zolar, odatlar...) bo'sh holatga tushib qolmasin.
    // Texnik tafsilot faqat konsolda; foydalanuvchiga — tushunarli matn va
    // "Qayta urinish" tugmasi.
    const [memR, habR, scoreR, logsR, rejR, statsR, teamsR] = await Promise.allSettled([
      getGroupMembers(group.id),
      getGroupHabits(group.id),
      getGroupScoreLogs(group.id),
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
    setScoreLogs(unwrap(scoreR, "scores", [] as ScoreLog[]));
    setMonthlyStats(unwrap(statsR, "stats", []));
    setSubteams(unwrap(teamsR, "teams", []));
    setTodayLogs(toLogMap(unwrap(logsR, "logs", [] as any[])));
    setRecentRejections(unwrap(rejR, "rejections", [] as any[]));

    // Co-admin a'zolar ro'yxati kelgandan keyin aniqlanadi — tasdiqlar
    // ro'yxatini shundan keyin so'raymiz (avval co-admin "0" ko'rardi).
    const amAdmin = isOwner || mem.some((m: any) => m.user_id === profile.id && m.role === "admin");
    // "peer" odat bo'lsa — oddiy a'zo ham boshqalarning belgisini tasdiqlaydi
    const peerHabits = (habR.status === "fulfilled" ? habR.value || [] : []).some((h: any) => normalizeApprovalMode(h.approval_mode) === "peer");
    if (amAdmin || peerHabits) {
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

    // O'tgan hafta g'olibi — har bir a'zoga ko'rinadi (sovrin bir marta
    // beriladi, kim birinchi ochsa ham). Sahifani kutdirmaymiz.
    settleGroupWeek(group.id).then(setWeekWinner).catch(() => {});

    // 14 kundan eski isbot rasmlarim — kuniga bir marta tozalanadi
    const stampKey = `group_proof_cleanup:${group.id}`;
    const day = getTashkentToday();
    try {
      if (localStorage.getItem(stampKey) !== day) {
        localStorage.setItem(stampKey, day);
        cleanupOldGroupProofs(group.id, profile.id).catch(() => {});
      }
    } catch { /* xotira yopiq */ }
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
      invalid_name: 'groups_err_invalid_name',
      already_nudged: 'groups_err_already_nudged',
      already_done: 'groups_err_already_done',
      nudge_limit: 'groups_err_nudge_limit',
      cannot_nudge_self: 'groups_err_generic',
      announcement_too_long: 'groups_err_ann_too_long',
      cannot_react_own: 'groups_err_generic',
      log_not_approved: 'groups_err_log_not_approved',
      not_group_member: 'groups_err_not_group_member',
      not_scheduled: 'groups_err_not_scheduled',
      photo_required: 'groups_photo_required',
      invalid_proof: 'groups_photo_upload_failed',
      cannot_approve_own: 'groups_err_cannot_approve_own',
      not_pending: 'groups_err_not_pending',
      nothing_today: 'groups_err_nothing_today',
      not_group_owner: 'groups_err_not_owner',
      minor_protected: 'groups_err_minor_protected',
      invalid_title: 'groups_err_invalid_name',
      invalid_target: 'groups_ch_err_target',
      invalid_dates: 'groups_ch_err_dates',
      challenge_limit: 'groups_ch_err_limit',
      challenge_not_found: 'groups_ch_err_not_found',
      habit_not_found: 'groups_ch_err_not_found',
      timer_not_done: 'groups_err_timer_not_done',
      invalid_timer: 'groups_err_timer_invalid',
      timer_limit: 'groups_err_timer_limit',
      invalid_auto_check: 'groups_err_generic',
      invite_expired: 'svc_group_invite_expired',
      request_not_found: 'groups_err_req_not_found',
      invalid_days: 'groups_err_generic',
      invalid_mode: 'groups_err_generic',
      invalid_comment: 'groups_err_generic',
      comment_limit: 'groups_err_comment_limit',
      group_full: 'groups_err_full',
      comment_not_found: 'groups_err_comment_not_found',
      cannot_report_own: 'groups_err_generic',
      log_not_found: 'groups_err_comment_not_found',
      invalid_voice: 'groups_voice_upload_failed',
      voice_missing: 'groups_voice_upload_failed',
      proof_missing: 'groups_photo_upload_failed',
      kicked_from_group: 'svc_group_kicked',
      voice_required: 'groups_voice_required',
    };
    for (const [code, key] of Object.entries(codes)) if (msg.includes(code)) return t(key);
    return friendlyError(e, t(fallbackKey));
  }

  // Guruh odati qo'shilganda/o'chirilganda shaxsiy odatlar ro'yxati ham yangilansin
  function refreshPersonalHabits() {
    queryClient.invalidateQueries({ queryKey: queryKeys.habits(profile.id) });
  }

  function clearProofPhoto() {
    setProofPhoto((prev) => { if (prev) URL.revokeObjectURL(prev.url); return null; });
  }

  async function pickProofPhoto(file: File | null | undefined) {
    if (!file) return;
    setPreparingPhoto(true);
    setError("");
    try {
      const now = new Date(Date.now() + 5 * 3600_000).toISOString();
      const stamp = `${now.slice(8, 10)}.${now.slice(5, 7)}.${now.slice(0, 4)} ${now.slice(11, 16)} · ${groupName}`;
      const blob = await prepareProofImage(file, stamp);
      setProofPhoto((prev) => { if (prev) URL.revokeObjectURL(prev.url); return { blob, url: URL.createObjectURL(blob) }; });
    } catch {
      setError(t('groups_photo_failed'));
    } finally {
      setPreparingPhoto(false);
    }
  }

  function openProof(habit: any) {
    clearProofPhoto();
    setProofHabitId(habit.id);
    setProofCount(habit.target_value || 1);
    setError("");
    verify.setHealth(null);
  }

  /** opts.timerId / opts.metric — taymer yoki Health Connect isboti (rasm o'rniga) */
  async function submitHabit(opts: { timerId?: string; metric?: number } = {}) {
    if (!proofHabitId || submitting) return;
    const habit = habits.find((h: any) => h.id === proofHabitId);
    const autoProof = !!opts.timerId || typeof opts.metric === "number";
    if (habit?.require_photo && !proofPhoto && !autoProof) { setError(t('groups_photo_required')); return; }
    if (habit?.require_voice && !voice.clip && !autoProof) { setError(t('groups_voice_required')); return; }
    if (voice.status === "recording") { setError(t('groups_voice_stop_first')); return; }
    setSubmitting(true);
    setError("");
    try {
      const reps = Math.max(1, proofCount || 1);
      let proofPath: string | null = null;
      if (proofPhoto) {
        try { proofPath = await uploadGroupProof(group.id, profile.id, proofPhoto.blob); }
        catch { throw new Error(t('groups_photo_upload_failed')); }
      }
      let voicePath: string | null = null;
      if (voice.clip) {
        try { voicePath = await uploadGroupVoice(group.id, profile.id, voice.clip.blob, voice.clip.format.ext, voice.clip.format.base); }
        catch { throw new Error(t('groups_voice_upload_failed')); }
      }
      const log = await logGroupHabit(proofHabitId, group.id, profile.id, true, reps, proofNote, proofPath,
        { ...opts, voicePath, voiceSeconds: voice.clip?.seconds ?? null });
      const auto = log.approval_status === "auto";
      const source = normalizeVerifySource(log.verify_source);
      setTodayLogs((prev) => ({
        ...prev,
        // Sardor/co-admin logi serverda darhol tasdiqlanadi ('auto')
        [proofHabitId]: { id: log.id, completed: true, status: auto ? "auto" : "pending", proofNote, rejectReason: "", source },
      }));
      if (opts.timerId) verify.forgetTimer(proofHabitId);
      verify.setHealth(null);
      if (auto) {
        postApi('/api/notify-group', { log_id: log.id }).catch(() => {});
        refreshScores();
      }
      toast.success(source === "timer" ? t('groups_marked_timer') : source === "health" ? t('groups_marked_health')
        : source === "trust" ? t('groups_marked_trust') : source === "spot" ? t('groups_marked_spot')
        : auto ? t('groups_marked_auto') : t('groups_marked_pending'));
      setProofHabitId(null);
      setProofNote("");
      setProofCount(1);
      clearProofPhoto();
      voice.clear();
    } catch (e: any) {
      setError(errText(e));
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
      refreshScores();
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
      setError(errText(e));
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
      setPendingApprovals((prev: any[]) => prev.filter((p: any) => p.group_habit_id !== habitId));
      refreshPersonalHabits();
    } catch (e: any) {
      toast.error(errText(e));
    }
  }

  async function handleLeaveGroup() {
    setLeaving(true);
    setLeaveError("");
    selfLeavingRef.current = true;
    try {
      await leaveGroup(group.id);
      onGroupRemoved(group.id);
    } catch (e: any) {
      selfLeavingRef.current = false;
      setLeaveError(e.message?.includes("owner_must_transfer") ? t('groups_err_owner_must_transfer') : friendlyError(e, t('groups_err_generic')));
      setLeaving(false);
    }
  }

  async function handleDeleteGroup() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setDeletingGroup(true);
    setLeaveError("");
    selfLeavingRef.current = true;
    try {
      await deleteGroup(group.id);
      onGroupRemoved(group.id);
    } catch (e: any) {
      selfLeavingRef.current = false;
      setLeaveError(friendlyError(e, t('groups_err_generic')));
      setDeletingGroup(false);
    }
  }

  function openMemberSheet(userId: string) {
    setMemberSheetId(userId);
    setMemberConfirm(null);
  }

  function closeMemberSheet() {
    setMemberSheetId(null);
    setMemberConfirm(null);
  }

  async function handleKickMember(userId: string) {
    setMemberActionId(userId);
    setError("");
    try {
      await kickMember(group.id, userId);
      setMembers((prev) => prev.filter((m: any) => m.user_id !== userId));
      // Server jamoadan ham chiqardi — ro'yxat filtri va sonlari darhol to'g'ri bo'lsin
      setSubteams((prev: any[]) => prev.map((tm: any) => ({
        ...tm, group_subteam_members: (tm.group_subteam_members || []).filter((x: any) => x.user_id !== userId),
      })));
      closeMemberSheet();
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
      toast.success(nextRole === "admin" ? t('groups_promoted') : t('groups_demoted'));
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
      closeMemberSheet();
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
      setError(friendlyError(e, t('groups_err_create_team')));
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
      setError(friendlyError(e, t('groups_err_save')));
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
      if (teamFilter === teamId) setTeamFilter(null);
    } catch (e: any) {
      toast.error(errText(e));
    } finally {
      setDeletingTeam(null);
    }
  }

  // ── Taklif qilish ──
  const inviteCode: string = group.invite_code || "";
  const inviteLink = inviteCode ? groupInviteLink(inviteCode) : "";

  async function copyInviteCode() {
    if (!(await copyText(inviteCode))) {
      toast.error(t('groups_copy_failed'));
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function shareInvite() {
    const text = t('groups_invite_share_text').replace('{name}', groupName).replace('{code}', inviteCode);
    const r = await shareLink({ title: groupName, text, url: inviteLink, dialogTitle: t('groups_invite') });
    if (r === "copied") toast.success(t('copied'));
    else if (r === "failed") toast.error(t('groups_copy_failed'));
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
      const monthLabel = monthYear(lang, tashkentTodayAnchor());
      const safeName = `${groupName}-${monthLabel}`.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 60);
      const r = await shareImage(png, {
        fileName: `${safeName || "group-stats"}.png`,
        title: groupName,
        text: `${groupName} — ${monthLabel}`,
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

  function openRename() {
    setShowSettings(false);
    setNameInput(groupName);
    setError("");
    setShowRename(true);
  }

  async function handleRename() {
    const name = nameInput.trim();
    if (!name || savingName) return;
    if (name === groupName) { setShowRename(false); return; }
    setSavingName(true);
    setError("");
    try {
      const saved = await renameGroup(group.id, name);
      setGroupName(saved);
      onGroupUpdated?.({ name: saved });
      setShowRename(false);
      toast.success(t('groups_renamed'));
    } catch (e: any) {
      setError(errText(e));
    } finally {
      setSavingName(false);
    }
  }

  // ── Ta'lim rejimi (G8) ──
  async function saveGroupKind(kind: GroupKind) {
    if (savingKind) return;
    if (kind === groupKind) { setShowKind(false); return; }
    setSavingKind(true);
    try {
      const g = await setGroupKindRpc(group.id, kind);
      const saved = normalizeGroupKind(g?.kind);
      setGroupKind(saved);
      onGroupUpdated?.({ kind: saved, rating_mode: g?.rating_mode });
      setShowKind(false);
      refreshPersonalHabits();
      toast.success(saved === "class" ? t('groups_kind_class_saved') : t('groups_kind_friends_saved'));
    } catch (e: any) {
      toast.error(errText(e));
    } finally {
      setSavingKind(false);
    }
  }

  async function handleNudgeAll() {
    if (nudgingAll) return;
    setNudgingAll(true);
    try {
      const n = await nudgeWaiting(group.id);
      social.refreshNudged();
      toast.success(n > 0 ? t('groups_nudge_all_sent').replace('{n}', String(n)) : t('groups_nudge_all_none'));
    } catch (e: any) {
      toast.error(errText(e));
    } finally {
      setNudgingAll(false);
    }
  }

  // 4 yorliq: Bugun · (sardor) Tekshirish · Reyting · A'zolar
  const tabs = [
    { id: "today" as DetailTab, label: t('groups_tab_today'), icon: CheckCircle2, badge: 0 },
    ...(canReview ? [{ id: "review" as DetailTab, label: t('groups_tab_review'), icon: ShieldCheck, badge: reviewableItems(pendingApprovals, habits, profile.id, isAdmin).length }] : []),
    { id: "rating" as DetailTab, label: t('groups_tab_rating'), icon: Trophy, badge: 0 },
    { id: "members" as DetailTab, label: t('groups_tab_members'), icon: Users, badge: 0 },
  ];
  // Oddiy a'zo "review" bilan ochsa (havola) — Bugun'ga
  const currentTab: DetailTab = activeTab === "review" && !canReview && !loading ? "today" : activeTab;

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
    '⚡': Zap,
  };
  const TEAM_ICON_NAMES = ['Zap', 'Flame', 'Trophy', 'Rocket', 'Gem', 'Star', 'Target', 'Crown', 'Shield', 'Heart', 'Sparkles', 'Mountain'];

  // Bazadagi standart birliklar ("daqiqa", "ta") ilova tomonidan yoziladi —
  // ko'rsatishda tanlangan tilga o'giramiz; foydalanuvchi kiritgani o'zgarmaydi.
  const unitLabel = (unit?: string | null): string => formatUnit(t, unit);

  // ── Reyting (1 tasdiqlangan bajarilish = 1 ball) ──
  const todayStr = getTashkentToday();
  const memberById = new Map<string, any>(members.map((m: any) => [m.user_id, m]));
  const memberIdList = participantIds;
  const rankingFor = (period: RatingPeriod) =>
    rankMembers(memberIdList, scoreLogs, periodStart(period, todayStr)).map((r) => {
      const p = memberById.get(r.userId)?.profiles;
      return {
        ...r,
        name: publicName(p),
        color: p?.avatar_color || "var(--color-emerald-400)",
        avatarUrl: p?.avatar_url || null,
        hasStar: p ? isStarActive(p) : false,
      };
    });
  const fullRanking = rankingFor(ratingPeriod);
  // Reyting ko'rinishi: a'zolar top-3 yoki faqat o'zini ko'rishi mumkin (sardor — hammasini)
  const ranking = visibleRanking(fullRanking, social.ratingMode, profile.id, isAdmin);
  const rankingTopPoints = Math.max(1, fullRanking[0]?.points || 0);
  const ratingLimited = !isAdmin && social.ratingMode !== "full";
  const myWeek = rankingFor("week").find((r) => r.userId === profile.id) || null;
  const weekWinnerName = weekWinner
    ? publicName(memberById.get(weekWinner.user_id)?.profiles, weekWinner.display_name || t('groups_member_fallback'))
    : "";

  // Statistika faqat hozirgi a'zolar bo'yicha (chiqarilganlar "5/4" qilmasin)
  const memberIds = new Set(memberIdList);
  const statsRows = members.length > 0 ? monthlyStats.filter((r) => memberIds.has(r.user_id)) : monthlyStats;

  // Oylik hisobot: a'zolar kesimida (ball = tasdiqlangan bajarilishlar)
  const memberStatsMap: Record<string, { name: string; color: string; avatarUrl: string | null; approved: number; pending: number; rejected: number; total: number }> = {};
  for (const row of statsRows) {
    if (!row.user_id) continue;
    if (!memberStatsMap[row.user_id]) {
      const mp = memberById.get(row.user_id)?.profiles || row.profiles;
      memberStatsMap[row.user_id] = {
        name: publicName(mp),
        color: mp?.avatar_color || "var(--color-emerald-400)",
        avatarUrl: mp?.avatar_url || null,
        approved: 0, pending: 0, rejected: 0, total: 0,
      };
    }
    memberStatsMap[row.user_id].total++;
    if (row.approval_status === "approved" || row.approval_status === "auto") memberStatsMap[row.user_id].approved++;
    else if (row.approval_status === "pending") memberStatsMap[row.user_id].pending++;
    else if (row.approval_status === "rejected") memberStatsMap[row.user_id].rejected++;
  }
  const allMemberStats = Object.entries(memberStatsMap).sort((a, b) => b[1].approved - a[1].approved);
  const rankedMemberStats = visibleRanking(
    allMemberStats.map((e, i) => ({ userId: e[0], rank: i + 1, e })),
    social.ratingMode, profile.id, isAdmin,
  ).map((r) => [r.e[0], r.e[1], r.rank] as const);
  const maxMonthApproved = Math.max(1, allMemberStats[0]?.[1].approved || 0);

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
  const monthStartStr = toDateStr(new Date(nowForStats.getFullYear(), nowForStats.getMonth(), 1));
  const startOf = (ts?: string | null) => {
    const d = ts ? getTashkentToday(new Date(ts)) : monthStartStr;
    return d > monthStartStr ? d : monthStartStr;
  };
  let maxPossibleCompletions = 0;
  for (const h of habits) {
    for (const m of participants) {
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

  // Bugungi holat
  // Hafta kunlari: bugun rejadagi odatlar (qolganlari — "bugun dam")
  const habitsToday = habits.filter((h: any) => isScheduledOn(h, todayStr));
  const habitsOffToday = habits.filter((h: any) => !isScheduledOn(h, todayStr));
  const todayIds = new Set(habitsToday.map((h: any) => h.id));
  const todayLogList = Object.entries(todayLogs).filter(([hid]) => todayIds.has(hid)).map(([, l]) => l);
  const todayDoneCount = todayLogList.filter((l) => l.completed && (l.status === "approved" || l.status === "auto")).length;
  const todayPendingCount = todayLogList.filter((l) => l.completed && l.status === "pending").length;

  // Tekshirish: sardor — hammasi; a'zo — "peer" odatlarda boshqalarniki
  const reviewItems = reviewableItems(pendingApprovals, habits, profile.id, isAdmin);

  // Yangi guruh: sardor uchun boshlash qadamlari
  const setupSteps = {
    habit: habits.length > 0,
    invite: members.length > 1,
    mark: Object.values(todayLogs).some((l) => l.completed) || scoreLogs.length > 0,
  };
  const showSetup = isAdmin && !loading && !(setupSteps.habit && setupSteps.invite && setupSteps.mark);

  // A'zolar ro'yxati — jamoa filtri
  const teamMemberIds = teamFilter
    ? new Set<string>((subteams.find((x: any) => x.id === teamFilter)?.group_subteam_members || []).map((m: any) => m.user_id))
    : null;
  const visibleMembers = teamMemberIds ? members.filter((m: any) => teamMemberIds.has(m.user_id)) : members;
  const memberSheet = memberSheetId ? memberById.get(memberSheetId) || null : null;

  // Faolsizlik (E4): sardorga — 3+ kun tasdiqlangan bajarilishi yo'q a'zolar
  const inactive = useMemo(() => (isAdmin
    ? inactiveMembers(participants.map((m: any) => ({
        id: m.user_id,
        since: m.joined_at ? getTashkentToday(new Date(m.joined_at)) : "0000-01-01",
      })).filter((m) => m.id !== profile.id), scoreLogs, todayStr, 3)
    : []), [isAdmin, participants, scoreLogs, todayStr, profile.id]);

  return {
    profile, group, onBack, onGroupRemoved, inputStyle, t, lang,
    // Sinfda profilga o'tish yo'q (E9)
    onUserClick: isClass ? undefined : onUserClick,
    groupKind, isClass, isObserver, observers, participants, participantIds,
    showKind, setShowKind, savingKind, saveGroupKind, nudgingAll, handleNudgeAll, inactive,
    activeTab: currentTab, setActiveTab,
    members, setMembers, habits, setHabits,
    ...social,
    ...challenges,
    ...verify,
    ...admin,
    ...compete,
    ...comments,
    voice,
    scoreLogs, weekWinner, weekWinnerName, ranking, rankingTopPoints, ratingLimited, myWeek, ratingPeriod, setRatingPeriod,
    todayLogs, setTodayLogs, recentRejections, todayDoneCount, todayPendingCount,
    pendingApprovals, setPendingApprovals, approvingIds,
    monthlyStats, subteams, setSubteams,
    loading, error, setError, loadError,
    copied, downloading, statsRef,
    showInvite, setShowInvite, inviteCode, inviteLink, shareInvite, copyInviteCode,
    editMode, setEditMode,
    memberSheetId, memberSheet, openMemberSheet, closeMemberSheet, memberConfirm, setMemberConfirm,
    teamFilter, setTeamFilter, visibleMembers, showTeams, setShowTeams,
    showCreateTeam, setShowCreateTeam, newTeamName, setNewTeamName, newTeamEmoji, setNewTeamEmoji, creatingTeam,
    managingTeam, setManagingTeam, managingSelected, setManagingSelected, savingTeamMembers, deletingTeam,
    tgLink, showTgEdit, setShowTgEdit, tgInput, setTgInput, savingTg,
    groupName, showRename, setShowRename, nameInput, setNameInput, savingName, openRename, handleRename,
    proofHabitId, setProofHabitId, proofNote, setProofNote, proofCount, setProofCount, submitting, openProof,
    proofPhoto, preparingPhoto, pickProofPhoto, clearProofPhoto,
    habitsToday, habitsOffToday, isOffDay, reviewItems, canReview, hasPeerHabits,
    rejectLogId, setRejectLogId, rejectReason, setRejectReason, rejecting,
    showAddHabit, setShowAddHabit, editingHabitId, setEditingHabitId,
    ownerId, isOwner, myMembership, isAdmin,
    showSettings, setShowSettings, leaveError, setLeaveError, leaving, confirmDelete, setConfirmDelete, deletingGroup,
    memberActionId,
    showSetup, setupSteps,
    loadAll, submitHabit, handleApprove, handleRejectSubmit, resetHabitForm, openEditHabit, handleDeleteHabit,
    handleLeaveGroup, handleDeleteGroup, handleKickMember, handleToggleCoAdmin, handleTransferOwnership,
    handleCreateTeam, openManageTeam, handleSaveTeamMembers, handleDeleteTeam,
    handleDownloadStats, handleSaveTgLink, refreshPersonalHabits,
    tabs, EMOJI_MAP, TEAM_ICON_NAMES, unitLabel,
    memberStatsMap, rankedMemberStats, maxMonthApproved, dailyTrend, habitBreakdown, maxHabitApproved,
    totalApprovedMonth, activeMembersCount, pendingCount, groupAvgPct,
  };
}

export type GroupDetailState = ReturnType<typeof useGroupDetail>;
