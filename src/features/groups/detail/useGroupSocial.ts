// Guruh ichidagi aloqa (G5): lenta, reaksiyalar, turtki, sardor e'loni,
// reyting ko'rinishi. useGroupDetail ichidan chaqiriladi.
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getGroupFeedLogs, getGroupReactions, toggleGroupReaction, getMyNudgesToday, nudgeMember,
  setGroupAnnouncement, setGroupRatingMode,
} from "../../../services/db";
import { addDays, getTashkentToday } from "../../../utils/date";
import {
  buildFeed, waitingMembers, indexReactions, toggleReactionLocal, normalizeRatingMode,
  type FeedLog, type ReactionIndex, type ReactionKind, type RatingMode,
} from "../../../utils/groupFeed";
import type { ScoreLog } from "../../../utils/groupScore";
import { makeIsOffDay } from "../../../utils/groupSchedule";

type T = (k: any) => string;

const HIDDEN_ANN_KEY = (groupId: string) => `group_ann_hidden:${groupId}`;
const FEED_PAGE = 15;

export function useGroupSocial({ group, profileId, members, participantIds, habits, scoreLogs, isAdmin, t, errText, onGroupUpdated }: {
  group: any;
  profileId: string;
  members: any[];
  /** Turtki kutiladiganlar (sinfda o'qituvchilarsiz) */
  participantIds: string[];
  habits: any[];
  scoreLogs: ScoreLog[];
  isAdmin: boolean;
  t: T;
  errText: (e: any) => string;
  onGroupUpdated?: (patch: Record<string, any>) => void;
}) {
  const today = getTashkentToday();
  const yesterday = addDays(today, -1);

  const [feedLogs, setFeedLogs] = useState<FeedLog[]>([]);
  const [feedLoaded, setFeedLoaded] = useState(false);
  const [reactions, setReactions] = useState<ReactionIndex>({});
  const [feedLimit, setFeedLimit] = useState(FEED_PAGE);
  const [nudged, setNudged] = useState<Set<string>>(new Set());
  const [nudgingId, setNudgingId] = useState<string | null>(null);

  // E'lon
  const [announcement, setAnnouncement] = useState<string>(group.announcement || "");
  const [announcementAt, setAnnouncementAt] = useState<string | null>(group.announcement_at || null);
  const [hiddenAnnAt, setHiddenAnnAt] = useState<string | null>(() => {
    try { return localStorage.getItem(HIDDEN_ANN_KEY(group.id)); } catch { return null; }
  });
  const [showAnnEdit, setShowAnnEdit] = useState(false);
  const [annInput, setAnnInput] = useState("");
  const [savingAnn, setSavingAnn] = useState(false);
  const [annError, setAnnError] = useState("");

  // Reyting ko'rinishi
  const [ratingMode, setRatingModeState] = useState<RatingMode>(normalizeRatingMode(group.rating_mode));
  const [showRatingMode, setShowRatingMode] = useState(false);
  const [savingRatingMode, setSavingRatingMode] = useState(false);

  useEffect(() => { setAnnouncement(group.announcement || ""); setAnnouncementAt(group.announcement_at || null); }, [group.announcement, group.announcement_at]);
  useEffect(() => { setRatingModeState(normalizeRatingMode(group.rating_mode)); }, [group.rating_mode]);

  // Lenta oxirgi 3 kun; eski so'rov javobi yangisini bosib ketmasin
  const reqId = useRef(0);
  async function reloadFeed() {
    const my = ++reqId.current;
    try {
      const logs = await getGroupFeedLogs(group.id, addDays(today, -2));
      if (my !== reqId.current) return;
      setFeedLogs(logs);
      setFeedLoaded(true);
      const ids = logs.filter((l: FeedLog) => l.approval_status !== "pending" && l.approval_status !== "rejected").map((l: FeedLog) => l.id);
      const rows = await getGroupReactions(group.id, ids);
      if (my !== reqId.current) return;
      setReactions(indexReactions(rows));
    } catch {
      if (my === reqId.current) setFeedLoaded(true);
    }
  }

  const reactReq = useRef(0);
  async function reloadReactions() {
    const my = ++reactReq.current;
    const ids = feedLogsRef.current.map((l) => l.id);
    try {
      const rows = await getGroupReactions(group.id, ids);
      if (my === reactReq.current) setReactions(indexReactions(rows)); // eskisi yangisini bosmasin
    } catch { /* keyingi yangilanishda */ }
  }
  const feedLogsRef = useRef<FeedLog[]>([]);
  feedLogsRef.current = feedLogs;

  useEffect(() => {
    reloadFeed();
    getMyNudgesToday(group.id, profileId, today).then((ids) => setNudged(new Set(ids))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id]);

  const memberIds = useMemo(() => members.map((m: any) => m.user_id), [members]);
  const profileById = useMemo(() => {
    const m: Record<string, any> = {};
    for (const x of members) m[x.user_id] = x.profiles;
    return m;
  }, [members]);

  // Dam kunlari (hech qaysi odat rejada emas) seriyani uzmaydi
  const daysKey = habits.map((h: any) => (h.days_of_week || []).join("")).join("|");
  const isOffDay = useMemo(() => makeIsOffDay(habits), [daysKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const feed = useMemo(
    () => buildFeed({ logs: feedLogs, scoreLogs, memberIds, days: [today, yesterday], isOffDay }),
    [feedLogs, scoreLogs, memberIds, today, yesterday, isOffDay],
  );
  const waiting = useMemo(
    () => (feedLoaded ? waitingMembers(participantIds, feedLogs, today, profileId) : []),
    [feedLoaded, participantIds, feedLogs, today, profileId],
  );

  function refreshNudged() {
    getMyNudgesToday(group.id, profileId, today).then((ids) => setNudged(new Set(ids))).catch(() => {});
  }

  async function handleReact(logId: string, kind: ReactionKind) {
    setReactions((prev) => toggleReactionLocal(prev, logId, kind, profileId));
    try {
      await toggleGroupReaction(logId, kind);
    } catch (e: any) {
      // Faqat shu bosishni qaytaramiz (boshqa reaksiyalar va realtime saqlansin)
      setReactions((prev) => toggleReactionLocal(prev, logId, kind, profileId));
      toast.error(errText(e));
    }
  }

  async function handleNudge(userId: string) {
    if (nudgingId) return;
    setNudgingId(userId);
    try {
      await nudgeMember(group.id, userId);
      setNudged((prev) => new Set(prev).add(userId));
      toast.success(t('groups_nudge_sent'));
    } catch (e: any) {
      const msg = String(e?.message || "");
      if (msg.includes("already_nudged")) setNudged((prev) => new Set(prev).add(userId));
      if (msg.includes("already_done")) reloadFeed();
      toast.error(errText(e));
    } finally {
      setNudgingId(null);
    }
  }

  // E'lon
  const annVisible = !!announcement && (isAdmin || hiddenAnnAt !== announcementAt);
  function hideAnnouncement() {
    setHiddenAnnAt(announcementAt);
    try { if (announcementAt) localStorage.setItem(HIDDEN_ANN_KEY(group.id), announcementAt); } catch { /* xotira yopiq */ }
  }
  function openAnnEdit() {
    setAnnInput(announcement);
    setAnnError("");
    setShowAnnEdit(true);
  }
  async function saveAnnouncement(clear = false) {
    if (savingAnn) return;
    const text = clear ? "" : annInput.trim();
    setSavingAnn(true);
    setAnnError("");
    try {
      const g = await setGroupAnnouncement(group.id, text || null);
      setAnnouncement(g?.announcement || "");
      setAnnouncementAt(g?.announcement_at || null);
      onGroupUpdated?.({ announcement: g?.announcement ?? null, announcement_at: g?.announcement_at ?? null });
      setShowAnnEdit(false);
      toast.success(text ? t('groups_ann_saved') : t('groups_ann_removed'));
    } catch (e: any) {
      setAnnError(errText(e));
    } finally {
      setSavingAnn(false);
    }
  }

  async function saveRatingMode(mode: RatingMode) {
    if (savingRatingMode || mode === ratingMode) { setShowRatingMode(false); return; }
    setSavingRatingMode(true);
    try {
      const saved = normalizeRatingMode(await setGroupRatingMode(group.id, mode));
      setRatingModeState(saved);
      onGroupUpdated?.({ rating_mode: saved });
      setShowRatingMode(false);
      toast.success(t('groups_rating_mode_saved'));
    } catch (e: any) {
      toast.error(errText(e));
    } finally {
      setSavingRatingMode(false);
    }
  }

  return {
    today, yesterday,
    feed, feedLoaded, feedLimit, setFeedLimit, feedPage: FEED_PAGE, reactions, handleReact, profileById,
    reloadFeed, reloadReactions,
    waiting, nudged, nudgingId, handleNudge, refreshNudged,
    announcement, announcementAt, annVisible, hideAnnouncement,
    showAnnEdit, setShowAnnEdit, annInput, setAnnInput, savingAnn, annError, openAnnEdit, saveAnnouncement,
    ratingMode, showRatingMode, setShowRatingMode, savingRatingMode, saveRatingMode,
  };
}

export type GroupSocialState = ReturnType<typeof useGroupSocial>;
