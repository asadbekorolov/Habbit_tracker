// G10 — boshqaruv va hisobot: taklif kodini yangilash (muddat bilan), qo'shilish
// so'rovlari, ovozsiz rejim, a'zo issiqlik xaritasi, odatlar holati, Excel hisobot.
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  resetGroupInvite, setGroupJoinMode, getJoinRequests, decideJoinRequest, setGroupMuted, getGroupInsightLogs, getGroupCapacity,
  type GroupInsightLog,
} from "../../../services/db";
import { cleanHabitName } from "../../../components/HabitIcon";
import { addDays, getTashkentToday } from "../../../utils/date";
import { weekStartOf } from "../../../utils/weekdays";
import { publicName } from "../../../utils/publicName";
import {
  memberHeatmap, heatmapPct, habitHealth, periodRange, buildReport, reportSheets, dayList,
  type InsightHabit, type InsightMember, type ReportPeriod,
} from "../../../utils/groupInsights";
import { buildXlsx, safeFileName, XLSX_MIME } from "../../../utils/xlsx";
import { shareBinaryFile } from "../../../utils/share";
import { normalizeCapacity, type GroupCapacity } from "../../../utils/groupLimit";

export type JoinMode = "open" | "request";
export type JoinRequest = { id: string; user_id: string; created_at: string; profiles: any };

const sinceOf = (m: any) => (m?.joined_at ? getTashkentToday(new Date(m.joined_at)) : "0000-01-01");

export function useGroupAdmin(opts: {
  group: any;
  t: (key: any) => string;
  errText: (e: any) => string;
  onGroupUpdated?: (patch: Record<string, any>) => void;
  isAdmin: boolean;
  myMembership: any;
  participants: any[];
  habits: any[];
  groupName: string;
  reloadMembers: () => void;
  memberCount: number;
}) {
  const { group, t, errText, onGroupUpdated, isAdmin, myMembership, participants, habits, groupName, reloadMembers, memberCount } = opts;

  // --- A'zolar limiti (G14, 076): sardorlarga sig'im ---
  const [capacity, setCapacity] = useState<GroupCapacity | null>(null);
  useEffect(() => {
    if (!isAdmin || memberCount === 0) return;
    let alive = true;
    getGroupCapacity(group.id).then((c) => { if (alive) setCapacity(normalizeCapacity(c)); });
    return () => { alive = false; };
  }, [group.id, isAdmin, memberCount]);
  const today = getTashkentToday();

  // --- Taklif kodi (F3) ---
  const [inviteExpiresAt, setInviteExpiresAt] = useState<string | null>(group.invite_expires_at ?? null);
  useEffect(() => { setInviteExpiresAt(group.invite_expires_at ?? null); }, [group.invite_expires_at]);
  const inviteExpired = !!inviteExpiresAt && new Date(inviteExpiresAt).getTime() <= Date.now();
  const [resettingInvite, setResettingInvite] = useState(false);

  async function resetInvite(validDays: number | null) {
    if (resettingInvite) return;
    setResettingInvite(true);
    try {
      const g = await resetGroupInvite(group.id, validDays);
      setInviteExpiresAt(g.invite_expires_at ?? null);
      onGroupUpdated?.({ invite_code: g.invite_code, invite_expires_at: g.invite_expires_at ?? null });
      toast.success(t('groups_invite_reset_done'));
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setResettingInvite(false);
    }
  }

  // --- Qo'shilish tartibi (F4) ---
  const [joinMode, setJoinModeState] = useState<JoinMode>(group.join_mode === "request" ? "request" : "open");
  useEffect(() => { setJoinModeState(group.join_mode === "request" ? "request" : "open"); }, [group.join_mode]);
  const [showJoinMode, setShowJoinMode] = useState(false);
  const [savingJoinMode, setSavingJoinMode] = useState(false);

  async function saveJoinMode(mode: JoinMode) {
    if (savingJoinMode || mode === joinMode) { setShowJoinMode(false); return; }
    setSavingJoinMode(true);
    try {
      const g = await setGroupJoinMode(group.id, mode);
      const saved: JoinMode = g.join_mode === "request" ? "request" : "open";
      setJoinModeState(saved);
      onGroupUpdated?.({ join_mode: saved });
      setShowJoinMode(false);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setSavingJoinMode(false);
    }
  }

  // --- So'rovlar (sardorga) ---
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const refreshJoinRequests = useCallback(() => {
    if (!isAdmin) { setJoinRequests([]); return; }
    getJoinRequests(group.id).then(setJoinRequests).catch(() => { /* 072 hali yo'q */ });
  }, [group.id, isAdmin]);
  useEffect(() => { refreshJoinRequests(); }, [refreshJoinRequests, joinMode]);

  async function decideRequest(req: JoinRequest, approve: boolean) {
    if (decidingId) return;
    setDecidingId(req.id);
    try {
      await decideJoinRequest(req.id, approve);
      setJoinRequests((prev) => prev.filter((r) => r.id !== req.id));
      if (approve) {
        toast.success(t('groups_req_accepted').replace('{name}', publicName(req.profiles)));
        reloadMembers();
      } else {
        toast(t('groups_req_declined'));
      }
    } catch (e) {
      toast.error(errText(e));
      refreshJoinRequests();
    } finally {
      setDecidingId(null);
    }
  }

  // --- Ovozsiz rejim (F6) ---
  const [muted, setMuted] = useState<boolean>(!!myMembership?.muted);
  useEffect(() => { setMuted(!!myMembership?.muted); }, [myMembership?.muted]);
  const [savingMute, setSavingMute] = useState(false);

  async function toggleMute() {
    if (savingMute) return;
    setSavingMute(true);
    try {
      const m = await setGroupMuted(group.id, !muted);
      setMuted(m);
      toast.success(m ? t('groups_muted_toast') : t('groups_unmuted_toast'));
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setSavingMute(false);
    }
  }

  // --- Analitika (G1, G2): oxirgi 28 kun, sardorga ---
  const insightHabits: InsightHabit[] = useMemo(() => habits.map((h: any) => ({
    id: h.id,
    name: cleanHabitName(h.name || ""),
    days_of_week: h.days_of_week,
    from: h.created_at ? getTashkentToday(new Date(h.created_at)) : null,
  })), [habits]);
  const insightMembers: InsightMember[] = useMemo(() => participants.map((m: any) => ({
    id: m.user_id, since: sinceOf(m), name: publicName(m.profiles),
  })), [participants]);

  const [insightLogs, setInsightLogs] = useState<GroupInsightLog[] | null>(null);
  // Xato bo'lsa bo'sh xarita (0%) emas — "qayta urinish" ko'rinadi
  const [insightsError, setInsightsError] = useState(false);
  const refreshInsights = useCallback(() => {
    if (!isAdmin) return;
    setInsightsError(false);
    getGroupInsightLogs(group.id, addDays(getTashkentToday(), -27))
      .then(setInsightLogs)
      .catch(() => setInsightsError(true));
  }, [group.id, isAdmin]);
  useEffect(() => { refreshInsights(); }, [refreshInsights]);

  // 4 to'liq hafta (dushanbadan), bugungacha
  const heatDays = useMemo(() => dayList(addDays(weekStartOf(today), -21), today), [today]);
  const heatmapFor = useCallback((userId: string) => {
    if (!insightLogs) return null;
    const m = insightMembers.find((x) => x.id === userId);
    if (!m) return null;
    const cells = memberHeatmap(m, insightHabits, insightLogs, heatDays);
    return { cells, pct: heatmapPct(cells) };
  }, [insightLogs, insightMembers, insightHabits, heatDays]);

  const habitHealthList = useMemo(
    () => (insightLogs && insightHabits.length > 0 ? habitHealth(insightHabits, insightLogs, insightMembers, today, 14) : []),
    [insightLogs, insightHabits, insightMembers, today],
  );

  // --- Excel hisobot (E5) ---
  const [showReport, setShowReport] = useState(false);
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>("this_week");
  const [exporting, setExporting] = useState(false);

  async function exportReport() {
    if (exporting) return;
    setExporting(true);
    try {
      const { from, to } = periodRange(reportPeriod, getTashkentToday());
      const logs = await getGroupInsightLogs(group.id, from, to);
      const report = buildReport(insightMembers, insightHabits, logs, from, to);
      const sheets = reportSheets(report, {
        members: t('groups_report_col_members'), habits: t('groups_report_col_habits'), n: t('groups_report_col_n'),
        member: t('groups_report_col_member'), habit: t('groups_report_col_habit'), done: t('groups_report_col_done'),
        possible: t('groups_report_col_possible'), pct: t('groups_report_col_pct'), pending: t('groups_report_col_pending'),
        rejected: t('groups_report_col_rejected'), activeDays: t('groups_report_col_active'),
        group: t('groups_report_col_group'), period: t('groups_report_col_period'),
      }, groupName, from, to);
      const bytes = buildXlsx(sheets);
      const title = t('groups_report_share_text').replace('{name}', groupName).replace('{from}', from).replace('{to}', to);
      const outcome = await shareBinaryFile(bytes, {
        fileName: `${safeFileName(groupName)}_${from}_${to}.xlsx`, mime: XLSX_MIME, title, text: title,
      });
      if (outcome === "failed") toast.error(t('groups_report_failed'));
      else if (outcome === "saved") toast.success(t('groups_report_saved'));
      if (outcome === "saved" || outcome === "shared") setShowReport(false);
    } catch (e) {
      toast.error(errText(e) || t('groups_report_failed'));
    } finally {
      setExporting(false);
    }
  }

  return {
    capacity,
    inviteExpiresAt, inviteExpired, resettingInvite, resetInvite,
    joinMode, showJoinMode, setShowJoinMode, savingJoinMode, saveJoinMode,
    joinRequests, decidingId, decideRequest, refreshJoinRequests,
    muted, savingMute, toggleMute,
    insightLogs, insightsError, refreshInsights, heatmapFor, habitHealthList,
    showReport, setShowReport, reportPeriod, setReportPeriod, exporting, exportReport,
  };
}
