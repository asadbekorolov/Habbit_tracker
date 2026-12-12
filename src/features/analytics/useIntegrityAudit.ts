// Tahlil sahifasi: halollik auditi holati. Keshdan darhol ko'rsatiladi, keyin
// audit qayta ishlaydi; ilova oldinga qaytganda (masalan ruxsat sozlamasidan)
// yana tekshiriladi.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  readCachedIntegrity,
  requestUsagePermission,
  runIntegrityAudit,
  type IntegrityState,
} from "../../services/integrityAudit";

export interface IntegrityAuditApi {
  state: IntegrityState;
  loading: boolean;
  refresh: () => Promise<IntegrityState>;
  enablePhoneControl: () => Promise<void>;
}

export function useIntegrityAudit(userId: string): IntegrityAuditApi {
  const [state, setState] = useState<IntegrityState>(() => readCachedIntegrity(userId));
  const [loading, setLoading] = useState(false);
  const running = useRef<Promise<IntegrityState> | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const refresh = useCallback(async () => {
    if (running.current) return running.current;
    setLoading(true);
    const p = runIntegrityAudit(userId)
      .then((s) => { setState(s); return s; })
      .catch(() => readCachedIntegrity(userId))
      .finally(() => { running.current = null; setLoading(false); });
    running.current = p;
    return p;
  }, [userId]);

  useEffect(() => {
    void refresh();
    // Har qaytishda emas: audit 6+ so'rov va UsageStats o'qishi. Ruxsat hali
    // berilmagan bo'lsa — darhol (foydalanuvchi sozlamadan qaytgan bo'lishi mumkin),
    // aks holda oxirgi tekshiruvdan 10 daqiqa o'tgan bo'lsa.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const st = stateRef.current;
      const age = st.checkedAt ? Date.now() - Date.parse(st.checkedAt) : Infinity;
      if (!st.granted || age > 10 * 60_000) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const enablePhoneControl = useCallback(async () => {
    await requestUsagePermission();
  }, []);

  return { state, loading, refresh, enablePhoneControl };
}
