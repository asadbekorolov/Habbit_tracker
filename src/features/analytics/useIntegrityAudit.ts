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
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const enablePhoneControl = useCallback(async () => {
    await requestUsagePermission();
  }, []);

  return { state, loading, refresh, enablePhoneControl };
}
