import { useCallback, useEffect, useRef, useState } from 'react';
import { useDayStreak } from './useDayStreak';
import { getTashkentToday } from '../utils/date';
import type { StreakOverlayMode } from '../components/streak/StreakOverlay';

const celebratedKey = (uid: string) => `streak_celebrated_${uid}`;

/**
 * Kunning birinchi bajarilgan odati (bugun: bajarilmagan → bajarilgan) —
 * seriya nishonlanadi. Kuniga bir marta (bekor qilib qayta belgilansa
 * takrorlanmaydi); ilova ochilganda allaqachon bajarilgan bo'lsa ko'rsatilmaydi.
 */
export function useStreakCelebration(uid: string | null | undefined) {
  const streak = useDayStreak(uid);
  const [mode, setMode] = useState<StreakOverlayMode | null>(null);
  const prev = useRef<{ uid: string; date: string; done: boolean } | null>(null);

  useEffect(() => {
    if (!uid || !streak.ready) return;
    const today = getTashkentToday();
    const p = prev.current;
    prev.current = { uid, date: today, done: streak.doneToday };
    if (!p || p.uid !== uid || p.date !== today) return;
    if (p.done || !streak.doneToday) return;
    try {
      if (localStorage.getItem(celebratedKey(uid)) === today) return;
      localStorage.setItem(celebratedKey(uid), today);
    } catch {
      /* localStorage yo'q — baribir ko'rsatamiz */
    }
    setMode('celebrate');
  }, [uid, streak.ready, streak.doneToday]);

  const openInfo = useCallback(() => setMode('info'), []);
  const close = useCallback(() => setMode(null), []);
  return { streak, mode, openInfo, close };
}
