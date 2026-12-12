import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { nativeNotificationService } from '../services/nativeNotificationService';
import { healthSyncService } from '../services/healthSyncService';
import { useHardwareBackButton } from './useHardwareBackButton';
import { App as CapacitorApp } from '@capacitor/app';
import { habitSyncQueue } from '../services/habitSyncQueue';
import { syncAutoMetrics } from '../services/autoMetricsService';
import { queryClient, queryKeys } from '../services/queryClient';
import { themeService } from '../services/themeService';

interface UseMobileLifecycleOptions {
  profileId?: string;
}

export function useMobileLifecycle({ profileId }: UseMobileLifecycleOptions) {
  // Mount global Android hardware back button listener (double-tap exit, modal close, subpage navigation)
  useHardwareBackButton();

  // Ilova fondan qaytganda saqlangan belgilarni darhol yuborish
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapacitorApp.addListener('resume', () => habitSyncQueue.flush());
    return () => { handle.then((h) => h.remove()).catch(() => {}); };
  }, []);

  // Avtomatik uyqu + ekran vaqti: ochilganda, fondan qaytganda va fonga o'tganda (kun oxiri yaqinidagi qiymat)
  useEffect(() => {
    if (!profileId || !Capacitor.isNativePlatform()) return;
    const run = () => {
      syncAutoMetrics(profileId).then(() => {
        queryClient.invalidateQueries({ queryKey: ['autoMetrics', profileId] });
        queryClient.invalidateQueries({ queryKey: queryKeys.health(profileId) });
      }).catch(() => {});
    };
    run();
    const resume = CapacitorApp.addListener('resume', run);
    const pause = CapacitorApp.addListener('pause', () => { syncAutoMetrics(profileId).catch(() => {}); });
    return () => {
      resume.then((h) => h.remove()).catch(() => {});
      pause.then((h) => h.remove()).catch(() => {});
    };
  }, [profileId]);

  // Status bar — doim qorong'i
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const updateStatusBar = async () => {
      try {
        // Ilova faqat qorong'i rejimda.
        await StatusBar.setStyle({ style: Style.Dark });
        await themeService.applyStatusBar();
      } catch (err) {
        console.warn('StatusBar update failed:', err);
      }
    };

    updateStatusBar();
  }, []);

  // Bildirishnoma kanallari. Ruxsat bu yerda SO'RALMAYDI: kirishdan oldin,
  // tushuntirishsiz chiqqan tizim oynasi ko'pincha rad etiladi. Ruxsat
  // birinchi ishga tushganda PermissionsPrimer'da (nima uchunligi bilan),
  // keyin Sozlamalar yoki odat eslatmasini yoqishda so'raladi.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const setupNotifications = async () => {
      try {
        await nativeNotificationService.init();
      } catch (err) {
        console.warn('Native notification setup failed:', err);
      }
    };

    setupNotifications();
  }, []);

  // Health Connect Auto-Sync
  useEffect(() => {
    if (!profileId || !Capacitor.isNativePlatform()) return;

    const syncHealth = async () => {
      try {
        // Ruxsat birinchi ishga tushganda PermissionsPrimer orqali so'raladi
        // (avval tushuntirish, keyin tizim oynasi). Bu yerda faqat sinxron:
        // Health Connect yo'q yoki ruxsatsiz bo'lsa syncAndSave o'zi to'xtaydi,
        // faqat bitta ruxsat (qadam yoki uyqu) bo'lsa — o'shanisi o'qiladi.
        await healthSyncService.syncAndSave(profileId);
      } catch (err) {
        console.warn('Health auto-sync failed:', err);
      }
    };

    syncHealth();
  }, [profileId]);
}
