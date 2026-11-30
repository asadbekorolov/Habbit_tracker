// Havola (/p/KOD, ?pack=KOD), idrok:// yoki .idrok fayl orqali kelgan to'plam:
// tizimga kirgach qabul qilish oynasi ochiladi; yopilganda saqlangan kod
// o'chiriladi. Ilova ochiq paytida kelgan kod PENDING_PACK_EVENT orqali.
import { useEffect, useState } from "react";
import { useUser } from "../../store/UserContext";
import { clearPendingPack, getPendingPack, PENDING_PACK_EVENT } from "../../utils/habitPack";
import { ImportHabitPackModal } from "./ImportHabitPackModal";

export function HabitPackImportGate() {
  const { profile } = useUser();
  const [code, setCode] = useState<string | null>(null);
  const profileId = profile?.id ?? null;

  useEffect(() => {
    if (!profileId) return;
    setCode(getPendingPack());
    const onChange = () => setCode(getPendingPack());
    window.addEventListener(PENDING_PACK_EVENT, onChange);
    return () => window.removeEventListener(PENDING_PACK_EVENT, onChange);
  }, [profileId]);

  if (!profileId || !code) return null;
  return (
    <ImportHabitPackModal
      code={code}
      onClose={() => {
        clearPendingPack();
        setCode(null);
      }}
    />
  );
}
