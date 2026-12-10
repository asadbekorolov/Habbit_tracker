// Musobaqalar, guruh seriyasi va haftalik xulosa (G7). useGroupDetail
// ichidan chaqiriladi.
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getGroupChallenges, getChallengeLogs, createGroupChallenge, deleteGroupChallenge, settleGroupChallenges,
} from "../../../services/db";
import { supabase } from "../../../services/supabase";
import { addDays, getTashkentToday, isoWeekdayOf } from "../../../utils/date";
import {
  visibleChallenges, canAddChallenge, challengeLogsFrom, teamTotal, challengeStatus, MAX_CHALLENGE_DAYS,
  type Challenge, type ChallengeLog, type ChallengeKind,
} from "../../../utils/groupChallenge";
import { groupStreak, weekSummary, type MemberSince } from "../../../utils/groupStreak";
import { periodStart, type ScoreLog } from "../../../utils/groupScore";
import { realtimeTopic } from "../../../utils/realtimeTopic";

type T = (k: any) => string;
export type ChallengeStart = "today" | "tomorrow" | "monday";

const KEEP_ENDED_DAYS = 7;
const WEEK_HIDDEN_KEY = (groupId: string) => `group_week_hidden:${groupId}`;

export function challengeStartDate(start: ChallengeStart, today: string): string {
  if (start === "tomorrow") return addDays(today, 1);
  if (start === "monday") return addDays(today, 8 - isoWeekdayOf(today));
  return today;
}

export function useGroupChallenges({ group, members, scoreLogs, isOffDay, t, errText }: {
  group: any;
  members: any[];
  scoreLogs: ScoreLog[];
  isOffDay: (d: string) => boolean;
  t: T;
  errText: (e: any) => string;
}) {
  const today = getTashkentToday();
  const [list, setList] = useState<Challenge[]>([]);
  const [logs, setLogs] = useState<ChallengeLog[]>([]);
  const [challengesLoaded, setChallengesLoaded] = useState(false);
  const [challengesError, setChallengesError] = useState(false);
  const [openChallengeId, setOpenChallengeId] = useState<string | null>(null);
  const [deletingChallenge, setDeletingChallenge] = useState(false);

  // Yaratish oynasi
  const [showCreateChallenge, setShowCreateChallenge] = useState(false);
  const [chTitle, setChTitle] = useState("");
  const [chKind, setChKind] = useState<ChallengeKind>("daily");
  const [chHabitId, setChHabitId] = useState<string>("");
  const [chTarget, setChTarget] = useState("");
  const [chStart, setChStart] = useState<ChallengeStart>("today");
  const [chDays, setChDays] = useState("30");
  const [creatingChallenge, setCreatingChallenge] = useState(false);
  const [challengeError, setChallengeError] = useState("");

  const reqId = useRef(0);
  const settled = useRef(new Set<string>());

  async function reloadChallenges() {
    const my = ++reqId.current;
    try {
      const rows = (await getGroupChallenges(group.id, addDays(today, -KEEP_ENDED_DAYS))) as Challenge[];
      if (my !== reqId.current) return;
      setChallengesError(false);
      setList(rows);
      const from = challengeLogsFrom(rows);
      const l = from ? await getChallengeLogs(group.id, from) : [];
      if (my !== reqId.current) return;
      setLogs(l);
      maybeSettle(rows, l);
    } catch (e) {
      console.error("reloadChallenges", e);
      if (my === reqId.current) setChallengesError(true);
    } finally {
      if (my === reqId.current) setChallengesLoaded(true);
    }
  }

  // Yakun yoki maqsadga yetish — server bir marta xabar yuboradi
  function maybeSettle(rows: Challenge[], l: ChallengeLog[]) {
    const due = rows.filter((c) =>
      (!c.finished_at && challengeStatus(c, today) === "ended") ||
      (c.kind === "team" && !c.goal_reached_at && c.target && teamTotal(c, l) >= c.target));
    const key = due.map((c) => c.id).sort().join("|");
    if (!key || settled.current.has(key)) return;
    settled.current.add(key);
    settleGroupChallenges(group.id)
      .then(() => getGroupChallenges(group.id, addDays(today, -KEEP_ENDED_DAYS)))
      .then((r) => setList(r as Challenge[]))
      .catch(() => {});
  }

  useEffect(() => {
    setChallengesLoaded(false);
    reloadChallenges();
    const channel = supabase
      .channel(realtimeTopic("group-ch:" + group.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "group_challenges", filter: `group_id=eq.${group.id}` },
        () => { reloadChallenges(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id]);

  // Ball o'zgarsa (tasdiqlash, yangi belgi) — musobaqa natijasi ham yangilanadi
  const scoreKey = scoreLogs.length;
  const firstScore = useRef(true);
  useEffect(() => {
    if (firstScore.current) { firstScore.current = false; return; }
    if (list.length > 0) reloadChallenges();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoreKey]);

  const challenges = useMemo(() => visibleChallenges(list, today, KEEP_ENDED_DAYS), [list, today]);
  const canAdd = canAddChallenge(list, today);
  const openChallenge = openChallengeId ? challenges.find((c) => c.id === openChallengeId) || null : null;

  // ── Guruh seriyasi va haftalik xulosa ──
  const memberSince: MemberSince[] = useMemo(() => members.map((m: any) => ({
    id: m.user_id,
    since: m.joined_at ? getTashkentToday(new Date(m.joined_at)) : "0000-01-01",
  })), [members]);
  const streak = useMemo(
    () => groupStreak({ members: memberSince, logs: scoreLogs, today, isOffDay }),
    [memberSince, scoreLogs, today, isOffDay],
  );

  const lastWeekStart = addDays(periodStart("week", today)!, -7);
  const summary = useMemo(
    () => weekSummary({ members: memberSince, logs: scoreLogs, weekStart: lastWeekStart }),
    [memberSince, scoreLogs, lastWeekStart],
  );
  const [weekHidden, setWeekHidden] = useState<string | null>(() => {
    try { return localStorage.getItem(WEEK_HIDDEN_KEY(group.id)); } catch { return null; }
  });
  const weekVisible = summary.total > 0 && weekHidden !== lastWeekStart;
  function hideWeekSummary() {
    setWeekHidden(lastWeekStart);
    try { localStorage.setItem(WEEK_HIDDEN_KEY(group.id), lastWeekStart); } catch { /* xotira yopiq */ }
  }

  // ── Yaratish ──
  function openCreateChallenge(habits: any[]) {
    setChTitle("");
    setChKind("daily");
    setChHabitId(habits[0]?.id || "");
    setChTarget("");
    setChStart("today");
    setChDays("30");
    setChallengeError("");
    setShowCreateChallenge(true);
  }

  const daysNum = Number(chDays);
  const daysValid = Number.isInteger(daysNum) && daysNum >= 1 && daysNum <= MAX_CHALLENGE_DAYS;
  const targetNum = Number(chTarget);
  const targetValid = chKind === "daily" || (Number.isInteger(targetNum) && targetNum >= 1 && targetNum <= 1_000_000);
  const createValid = chTitle.trim().length > 0 && chTitle.trim().length <= 60 && daysValid && targetValid;

  async function submitChallenge() {
    if (!createValid || creatingChallenge) return;
    setCreatingChallenge(true);
    setChallengeError("");
    try {
      const startDate = challengeStartDate(chStart, today);
      await createGroupChallenge(group.id, {
        title: chTitle.trim(),
        kind: chKind,
        groupHabitId: chHabitId || null,
        target: chKind === "team" ? targetNum : null,
        startDate,
        endDate: addDays(startDate, daysNum - 1),
      });
      setShowCreateChallenge(false);
      toast.success(t("groups_ch_created"));
      reloadChallenges();
    } catch (e) {
      setChallengeError(errText(e));
    } finally {
      setCreatingChallenge(false);
    }
  }

  async function handleDeleteChallenge(id: string) {
    if (deletingChallenge) return;
    setDeletingChallenge(true);
    try {
      await deleteGroupChallenge(id);
      setOpenChallengeId(null);
      setList((prev) => prev.filter((c) => c.id !== id));
      toast.success(t("groups_ch_deleted"));
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setDeletingChallenge(false);
    }
  }

  return {
    challenges, challengeLogs: logs, challengesLoaded, challengesError, canAddChallenge: canAdd, reloadChallenges,
    openChallenge, setOpenChallengeId, deletingChallenge, handleDeleteChallenge,
    showCreateChallenge, setShowCreateChallenge, openCreateChallenge,
    chTitle, setChTitle, chKind, setChKind, chHabitId, setChHabitId, chTarget, setChTarget,
    chStart, setChStart, chDays, setChDays, creatingChallenge, challengeError, createValid, daysValid, targetValid,
    submitChallenge,
    groupStreak: streak,
    weekSummary: summary, weekVisible, hideWeekSummary,
  };
}
