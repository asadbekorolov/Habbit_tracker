import { useSyncExternalStore } from "react";
import { getTashkentHour, getTashkentToday, LOG_GRACE_HOUR } from "../utils/date";

/**
 * Toshkent bo'yicha "bugun" va kechani belgilash oynasi (09:00 gacha).
 * Ekran yarim tundan yoki 09:00 dan keyin ochiq qolsa ham, ilova qaytib
 * ochilganda ham (visibilitychange/focus) komponent yangi kunga o'tadi —
 * aks holda belgi kechagi kunga tushardi.
 */
function snapshot(): string {
  const now = new Date();
  return `${getTashkentToday(now)}|${getTashkentHour(now) < LOG_GRACE_HOUR ? 1 : 0}`;
}

let current = snapshot();
const listeners = new Set<() => void>();
let timer: number | null = null;

function check() {
  const next = snapshot();
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (listeners.size === 1) {
    timer = window.setInterval(check, 20_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
  }
  check();
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) {
      if (timer !== null) window.clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    }
  };
}

export function useTashkentDay(): { today: string; yesterdayOpen: boolean } {
  const s = useSyncExternalStore(subscribe, () => current, () => current);
  const [today, open] = s.split("|");
  return { today, yesterdayOpen: open === "1" };
}
