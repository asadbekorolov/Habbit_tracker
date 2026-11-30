// Personaj g'alabasi: odat belgilanganda istalgan joydan chaqiriladi,
// ekrandagi personajlar 900 ms "celebrate" pozasiga o'tadi.
import { useEffect, useRef, useState } from "react";

export const CHARACTER_CELEBRATE_EVENT = "idrok:character-celebrate";
export const CELEBRATE_MS = 900;

export function celebrateCharacter(): void {
  try { window.dispatchEvent(new CustomEvent(CHARACTER_CELEBRATE_EVENT)); } catch { /* yo'q */ }
}

/** { active, key } — key har g'alabada oshadi (halqa animatsiyasi qayta boshlanadi) */
export function useCelebration(ms = CELEBRATE_MS): { active: boolean; key: number } {
  const [state, setState] = useState({ active: false, key: 0 });
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const on = () => {
      window.clearTimeout(timer.current);
      setState((s) => ({ active: true, key: s.key + 1 }));
      timer.current = window.setTimeout(() => setState((s) => ({ ...s, active: false })), ms);
    };
    window.addEventListener(CHARACTER_CELEBRATE_EVENT, on);
    return () => {
      window.removeEventListener(CHARACTER_CELEBRATE_EVENT, on);
      window.clearTimeout(timer.current);
    };
  }, [ms]);
  return state;
}
