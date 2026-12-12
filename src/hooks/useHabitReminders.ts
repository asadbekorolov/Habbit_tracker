// Odat eslatmalari va kunlik eslatmani qurilmada doim to'g'ri holatda ushlab
// turadi (services/notificationService.ts → syncReminders). Qayta moslanadi:
//  - odatlar ro'yxati o'zgarsa (nom, hafta kunlari, o'chirish, arxiv);
//  - til almashsa (matn yangi tilda qo'yiladi);
//  - eslatma vaqti yoki "Barcha eslatmalar" tugmasi o'zgarsa;
//  - ruxsat berilsa;
//  - ilovaga qaytilganda (ruxsat tizim sozlamalarida o'zgargan yoki tizim
//    eslatmalarni tashlab yuborgan bo'lishi mumkin).
import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { useHabitsQuery } from './queries';
import { notificationService, NOTIF_PERMISSION_EVENT, REMINDERS_CHANGED_EVENT } from '../services/notificationService';

export function useHabitReminders(uid: string | null | undefined, lang: string) {
  const { data: habits } = useHabitsQuery(uid);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const bump = () => setTick((x) => x + 1);
    const onVisible = () => { if (document.visibilityState === 'visible') bump(); };
    window.addEventListener(REMINDERS_CHANGED_EVENT, bump);
    window.addEventListener(NOTIF_PERMISSION_EVENT, bump);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener(REMINDERS_CHANGED_EVENT, bump);
      window.removeEventListener(NOTIF_PERMISSION_EVENT, bump);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    // Odatlar yuklanmaguncha tegilmaydi: bo'sh ro'yxat bilan moslash
    // mavjud eslatmalarni bekor qilib yuborardi
    if (!uid || !habits || !Capacitor.isNativePlatform()) return;
    notificationService.syncReminders(uid, habits).catch((e) => console.warn('reminder sync failed', e));
  }, [uid, habits, lang, tick]);
}
