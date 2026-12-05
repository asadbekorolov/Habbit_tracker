// Ikki bosqichli tasdiq: birinchi bosish "qurollantiradi" (tugma qizil bo'lib
// "Tasdiqlash" deydi), ikkinchi bosish — bajaradi. 3 soniyada bosilmasa
// o'z holiga qaytadi. Boshqalarga ta'sir qiladigan o'chirishlar uchun
// (guruhdan chiqish, a'zoni chiqarish, guruh odati/jamoasini o'chirish).
import { useCallback, useEffect, useRef, useState } from "react";

export function useConfirmTap(timeoutMs = 3000) {
  const [armed, setArmed] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const tap = useCallback(
    (id: string, action: () => void) => {
      window.clearTimeout(timer.current);
      if (armed === id) {
        setArmed(null);
        action();
        return;
      }
      setArmed(id);
      timer.current = window.setTimeout(() => setArmed(null), timeoutMs);
    },
    [armed, timeoutMs],
  );

  return { armed, isArmed: (id: string) => armed === id, tap, reset: () => setArmed(null) };
}
