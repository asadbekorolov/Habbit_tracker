// Mavzuni qo'llash va saqlash (qurilmada, localStorage). Ilova ochilishida
// React'dan oldin chaqiriladi — rang "miltillamaydi".
import { useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { StatusBar } from "@capacitor/status-bar";
import {
  DEFAULT_THEME,
  THEME_VARIABLE_NAMES,
  backgroundHex,
  parseThemePrefs,
  themeVariables,
  type ThemePrefs,
} from "../utils/theme";

const KEY = "idrok_theme";
/** Standart mavzuda Android holat paneli (avvalgidek) */
const DEFAULT_STATUS_BAR = "#0E1117";

let current: ThemePrefs = read();
const listeners = new Set<() => void>();

function read(): ThemePrefs {
  try {
    return parseThemePrefs(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_THEME };
  }
}

function applyToDom(p: ThemePrefs) {
  if (typeof document === "undefined") return;
  const style = document.documentElement.style;
  for (const name of THEME_VARIABLE_NAMES) style.removeProperty(name);
  for (const [name, value] of Object.entries(themeVariables(p))) style.setProperty(name, value);
}

async function applyStatusBar(p: ThemePrefs) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setBackgroundColor({ color: p.bg === DEFAULT_THEME.bg ? DEFAULT_STATUS_BAR : backgroundHex(p) });
  } catch {
    /* holat paneli yo'q (veb) */
  }
}

export const themeService = {
  get: (): ThemePrefs => current,
  /** Ilova ochilishida bir marta */
  init() {
    current = read();
    applyToDom(current);
  },
  set(next: ThemePrefs) {
    current = parseThemePrefs(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      /* saqlab bo'lmadi — joriy seansda baribir ishlaydi */
    }
    applyToDom(current);
    void applyStatusBar(current);
    listeners.forEach((l) => l());
  },
  reset() {
    themeService.set({ ...DEFAULT_THEME });
  },
  applyStatusBar: () => applyStatusBar(current),
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
  },
};

export function useTheme(): [ThemePrefs, (p: ThemePrefs) => void] {
  const prefs = useSyncExternalStore(themeService.subscribe, themeService.get, themeService.get);
  return [prefs, themeService.set];
}
