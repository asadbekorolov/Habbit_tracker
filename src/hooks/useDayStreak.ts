// Kunlik seriya (umumiy olov) — tepa panel, Bosh sahifa va nishonlash oynasi
// uchun yagona manba. Bugungi va kechagi belgilar kunlik keshdan olinadi
// (habitSyncQueue ularni darhol yangilaydi), qolgan tarix — barcha davr loglaridan.
import { useMemo } from 'react';
import { useAllTimeLogsQuery, useDayLogsQuery, useFreezeInfoQuery, useHabitsQuery } from './queries';
import { addDays, getTashkentToday, isTashkentDateOpen } from '../utils/date';
import { useTashkentDay } from './useTashkentDay';
import { computeDayStreak, isScheduledOn, type DayStreak } from '../utils/streaks';

export interface DayStreakState extends DayStreak {
  /** Bugungi holat yuklandi — o'tishlarni (bajarilmagan → bajarilgan) shundan keyin kuzatish mumkin */
  ready: boolean;
}

export function useDayStreak(uid: string | null | undefined): DayStreakState {
  const { today } = useTashkentDay();
  const yesterday = addDays(today, -1);
  const allQ = useAllTimeLogsQuery(uid);
  const todayQ = useDayLogsQuery(uid, today);
  const yesterdayQ = useDayLogsQuery(uid, yesterday);
  const freezeQ = useFreezeInfoQuery(uid);
  const habitsQ = useHabitsQuery(uid);

  const streak = useMemo(() => {
    const active = new Set<string>();
    for (const l of allQ.data || []) {
      if (l.completed && l.log_date !== today && l.log_date !== yesterday) active.add(l.log_date);
    }
    // Bugun va kecha — kunlik keshdan (belgilash darhol ko'rinadi)
    const dayDone = (rows: { completed: boolean }[] | undefined) => (rows || []).some((r) => r.completed);
    if (dayDone(todayQ.data)) active.add(today);
    if (yesterdayQ.data ? dayDone(yesterdayQ.data) : (allQ.data || []).some((l) => l.completed && l.log_date === yesterday)) {
      active.add(yesterday);
    }

    // Dam olish kuni: ijobiy odatlar bor, lekin shu kunga hech biri rejalashtirilmagan
    const schedules = (habitsQ.data || []).filter((h) => h.type !== 'negative').map((h) => h.days_of_week);
    const isRestDay = (d: string) => schedules.length > 0 && schedules.every((s) => !isScheduledOn(s, d));

    return computeDayStreak({
      activeDates: active,
      today,
      freezeDates: freezeQ.data?.dates,
      isRestDay,
      yesterdayOpen: isTashkentDateOpen(yesterday),
    });
  }, [allQ.data, todayQ.data, yesterdayQ.data, freezeQ.data?.dates, habitsQ.data, today, yesterday]);

  return { ...streak, ready: todayQ.isSuccess && allQ.isSuccess };
}
