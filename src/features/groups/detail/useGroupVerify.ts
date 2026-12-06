// G9 — avtomatik tekshiruv holati: ishonch rejimi va bali, taymer seanslari,
// Health Connect o'qishi. Belgilashning o'zi — useGroupDetail.submitHabit.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import {
  getGroupTrust, setGroupTrustAuto, startGroupTimer, cancelGroupTimer, getOpenGroupTimers, type GroupTimerSession,
} from "../../../services/db";
import { healthSyncService } from "../../../services/healthSyncService";
import { nativeNotificationService } from "../../../services/nativeNotificationService";
import { cleanHabitName } from "../../../components/HabitIcon";
import { normalizeAutoCheck } from "../../../utils/autoVerify";

export type TrustRow = { user_id: string; good: number; bad: number; trusted: boolean };
export type HealthReading = { habitId: string; loading: boolean; value?: number; reason?: "web" | "unavailable" | "denied" | "error" };

/** Taymer bildirishnomasi id'si — seans bo'yicha barqaror, Android int oralig'ida */
function notifId(sessionId: string): number {
  let h = 0;
  for (let i = 0; i < sessionId.length; i++) { h = (h << 5) - h + sessionId.charCodeAt(i); h |= 0; }
  return 1_000_000 + (Math.abs(h) % 900_000_000);
}

export function useGroupVerify(opts: {
  group: any;
  t: (key: any) => string;
  errText: (e: any) => string;
  onGroupUpdated?: (patch: Record<string, any>) => void;
}) {
  const { group, t, errText, onGroupUpdated } = opts;

  // --- Ishonch rejimi (B4/B5) ---
  const [trustAuto, setTrustAuto] = useState<boolean>(!!group.trust_auto);
  useEffect(() => { setTrustAuto(!!group.trust_auto); }, [group.trust_auto]);
  const [showTrust, setShowTrust] = useState(false);
  const [savingTrust, setSavingTrust] = useState(false);
  const [trust, setTrust] = useState<Record<string, TrustRow>>({});

  const refreshTrust = useCallback(() => {
    getGroupTrust(group.id)
      .then((rows) => setTrust(Object.fromEntries(rows.map((r) => [r.user_id, r]))))
      .catch(() => { /* 071 hali ishga tushmagan bo'lsa — bo'sh */ });
  }, [group.id]);
  useEffect(() => { refreshTrust(); }, [refreshTrust]);

  async function saveTrustAuto(on: boolean) {
    if (savingTrust || on === trustAuto) { setShowTrust(false); return; }
    setSavingTrust(true);
    try {
      const g = await setGroupTrustAuto(group.id, on);
      setTrustAuto(!!g.trust_auto);
      onGroupUpdated?.({ trust_auto: !!g.trust_auto });
      setShowTrust(false);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setSavingTrust(false);
    }
  }

  // --- Taymer (B6) ---
  const [timers, setTimers] = useState<Record<string, GroupTimerSession>>({});
  const [timerBusy, setTimerBusy] = useState<string | null>(null);
  useEffect(() => {
    getOpenGroupTimers(group.id)
      .then((list) => setTimers(Object.fromEntries(list.map((x) => [x.group_habit_id, x]))))
      .catch(() => { /* jadval yo'q — taymer yo'q */ });
  }, [group.id]);

  async function startTimer(habit: any) {
    if (timerBusy) return;
    setTimerBusy(habit.id);
    try {
      const sess = await startGroupTimer(habit.id);
      setTimers((prev) => ({ ...prev, [habit.id]: sess }));
      // Tugaganda eslatma (ilova yopiq bo'lsa ham) — faqat telefonda
      const at = new Date(new Date(sess.started_at).getTime() + (habit.target_value || 1) * 60_000);
      if (Capacitor.isNativePlatform() && at.getTime() > Date.now()) {
        nativeNotificationService.scheduleLocal(cleanHabitName(habit.name), t("groups_timer_done_notif"), notifId(sess.id), at).catch(() => {});
      }
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setTimerBusy(null);
    }
  }

  function forgetTimer(habitId: string) {
    setTimers((prev) => {
      const sess = prev[habitId];
      if (!sess) return prev;
      if (Capacitor.isNativePlatform()) LocalNotifications.cancel({ notifications: [{ id: notifId(sess.id) }] }).catch(() => {});
      const next = { ...prev };
      delete next[habitId];
      return next;
    });
  }

  async function cancelTimer(habitId: string) {
    const sess = timers[habitId];
    if (!sess || timerBusy) return;
    setTimerBusy(habitId);
    try {
      await cancelGroupTimer(sess.id);
      forgetTimer(habitId);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setTimerBusy(null);
    }
  }

  // --- Health Connect (C) ---
  const [health, setHealth] = useState<HealthReading | null>(null);
  async function readHealth(habit: any) {
    const check = normalizeAutoCheck(habit.auto_check);
    if (check !== "steps" && check !== "sleep") return;
    setHealth({ habitId: habit.id, loading: true });
    const r = await healthSyncService.readGroupMetric(check);
    setHealth(r.ok ? { habitId: habit.id, loading: false, value: r.value } : { habitId: habit.id, loading: false, reason: r.reason });
  }

  return {
    trustAuto, showTrust, setShowTrust, savingTrust, saveTrustAuto, trust, refreshTrust,
    timers, timerBusy, startTimer, cancelTimer, forgetTimer,
    health, setHealth, readHealth,
  };
}
