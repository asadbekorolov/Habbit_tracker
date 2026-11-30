// Personaj kiyimlari — yagona React Query keshi. Sotib olish va kiyish keshni
// darhol (optimistik) yangilaydi, shuning uchun Bosh sahifa, mini avatar,
// Profil va Do'kondagi personaj bir vaqtda, kutmasdan o'zgaradi.
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { equipWearable, getMyWearables, purchaseWearable } from "../services/db";
import { queryKeys } from "../services/queryClient";
import {
  EMPTY_WEARABLES,
  withSlot,
  type WearableId,
  type WearableSlot,
  type WearablesState,
} from "../utils/wearables";

const enabledFor = (uid?: string | null) => !!uid && uid !== "user-1";

export const wearablesQuery = (uid: string) =>
  queryOptions<WearablesState>({
    queryKey: queryKeys.wearables(uid),
    queryFn: getMyWearables,
    staleTime: 5 * 60_000,
  });

export function useWearablesQuery(uid?: string | null) {
  return useQuery({ ...wearablesQuery(uid || ""), enabled: enabledFor(uid) });
}

/** Hozirgi holat (yuklanmagan bo'lsa — bo'sh: asosiy sport kiyimi) */
export function useWearables(uid?: string | null): WearablesState {
  const q = useWearablesQuery(uid);
  return q.data ?? EMPTY_WEARABLES;
}

export function useWearableActions(uid: string) {
  const qc = useQueryClient();
  const key = queryKeys.wearables(uid);

  /** Sotib oladi va darhol kiyadi; yangi tanga balansini qaytaradi */
  const purchase = useCallback(async (itemId: WearableId): Promise<number> => {
    const r = await purchaseWearable(itemId);
    qc.setQueryData<WearablesState>(key, (old) => {
      const cur = old ?? EMPTY_WEARABLES;
      return { owned: cur.owned.includes(itemId) ? cur.owned : [...cur.owned, itemId], loadout: r.loadout };
    });
    return r.coins;
  }, [qc, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Kiyish / yechish: avval ekranda, keyin serverda; xato bo'lsa qaytariladi */
  const equip = useCallback(async (slot: WearableSlot, itemId: WearableId | null): Promise<void> => {
    const prev = qc.getQueryData<WearablesState>(key);
    const cur = prev ?? EMPTY_WEARABLES;
    qc.setQueryData<WearablesState>(key, { ...cur, loadout: withSlot(cur.loadout, slot, itemId) });
    try {
      const loadout = await equipWearable(slot, itemId);
      qc.setQueryData<WearablesState>(key, (old) => ({ ...(old ?? cur), loadout }));
    } catch (e) {
      qc.setQueryData<WearablesState>(key, prev ?? cur);
      throw e;
    }
  }, [qc, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  return { purchase, equip };
}
