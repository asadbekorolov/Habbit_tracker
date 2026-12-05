// Seriya nishonlanishidagi vibratsiya. Oddiy bosishlardagi vibratsiya
// sozlamada yoqilmaguncha o'chiq (batareya), lekin seriya — asosiy yutuq:
// foydalanuvchi sozlamada vibratsiyani ATAYLAB o'chirmagan bo'lsa ishlaydi.
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type StreakHaptic = 'pop' | 'tick' | 'success' | 'warning';

function allowed(): boolean {
  try {
    return localStorage.getItem('haptics_enabled') !== 'false';
  } catch {
    return true;
  }
}

const WEB_PATTERN: Record<StreakHaptic, number | number[]> = {
  pop: [40, 30, 60],
  tick: 25,
  success: [30, 50, 30, 50, 90],
  warning: [60, 80, 60],
};

export async function streakHaptic(kind: StreakHaptic): Promise<void> {
  if (!allowed()) return;
  try {
    if (Capacitor.isNativePlatform()) {
      if (kind === 'pop') await Haptics.impact({ style: ImpactStyle.Heavy });
      else if (kind === 'tick') await Haptics.impact({ style: ImpactStyle.Medium });
      else if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
      else await Haptics.notification({ type: NotificationType.Warning });
      return;
    }
    // Mobil brauzer (Android Chrome) — Vibration API
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(WEB_PATTERN[kind]);
    }
  } catch {
    /* vibratsiya ixtiyoriy */
  }
}
