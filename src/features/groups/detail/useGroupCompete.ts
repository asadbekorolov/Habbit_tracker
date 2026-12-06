// G11 — jamoalar musobaqasi (D6), guruh nishonlari (D8), tendensiya (G3).
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { settleGroupBadges, getGroupBadges, type GroupBadgeRow } from "../../../services/db";
import { getTashkentToday } from "../../../utils/date";
import { periodStart, type RatingPeriod, type ScoreLog } from "../../../utils/groupScore";
import {
  teamStandings, weeklyTrend, trendDelta, badgeViews, groupAgeDays, isBadgeKey,
  type CompeteHabit, type CompeteMember, type CompeteTeam,
} from "../../../utils/groupCompete";

const sinceOf = (m: any) => (m?.joined_at ? getTashkentToday(new Date(m.joined_at)) : "0000-01-01");

export function useGroupCompete(opts: {
  group: any;
  t: (key: any) => string;
  participants: any[];
  members: any[];
  habits: any[];
  scoreLogs: ScoreLog[];
  subteams: any[];
  ratingPeriod: RatingPeriod;
}) {
  const { group, t, participants, members, habits, scoreLogs, subteams, ratingPeriod } = opts;
  const today = getTashkentToday();

  const competeHabits: CompeteHabit[] = useMemo(() => habits.map((h: any) => ({
    id: h.id, days_of_week: h.days_of_week, from: h.created_at ? getTashkentToday(new Date(h.created_at)) : null,
  })), [habits]);
  const competeMembers: CompeteMember[] = useMemo(
    () => participants.map((m: any) => ({ id: m.user_id, since: sinceOf(m) })), [participants]);

  // --- D6: jamoalar (kamida 2 ta jamoa bo'lsa) ---
  const teamRows = useMemo(() => {
    if (subteams.length < 2) return [];
    const teams: CompeteTeam[] = subteams.map((s: any) => ({
      id: s.id, name: s.name, emoji: s.emoji,
      memberIds: (s.group_subteam_members || []).map((m: any) => m.user_id),
    }));
    const from = periodStart(ratingPeriod, today)
      ?? competeMembers.reduce((m, x) => (x.since < m ? x.since : m), today);
    return teamStandings(teams, competeMembers, competeHabits, scoreLogs, from, today);
  }, [subteams, ratingPeriod, today, competeMembers, competeHabits, scoreLogs]);

  // --- G3: tendensiya (8 hafta) ---
  const trend = useMemo(() => weeklyTrend(competeMembers, competeHabits, scoreLogs, today, 8),
    [competeMembers, competeHabits, scoreLogs, today]);
  const trendChange = useMemo(() => trendDelta(trend), [trend]);

  // --- D8: nishonlar — ochilganda hisoblanadi ---
  const [badgeRows, setBadgeRows] = useState<GroupBadgeRow[]>([]);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const fresh = await settleGroupBadges(group.id);
        const all = await getGroupBadges(group.id);
        if (!alive) return;
        setBadgeRows(all);
        const best = fresh.find((b) => isBadgeKey(b.badge));
        if (best) toast.success(t('groups_badge_new').replace('{name}', t(`groups_badge_${best.badge}` as any)));
      } catch { /* 073 hali ishga tushmagan bo'lsa — nishonsiz */ }
    })();
    return () => { alive = false; };
  }, [group.id]);

  const badges = useMemo(() => {
    const created = group.created_at ? getTashkentToday(new Date(group.created_at)) : today;
    return badgeViews(badgeRows, groupAgeDays(created, today), scoreLogs.length, members.length);
  }, [badgeRows, group.created_at, today, scoreLogs.length, members.length]);

  return { teamRows, trend, trendChange, badges };
}
