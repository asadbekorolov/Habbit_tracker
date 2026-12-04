// Personaj kuchlari — React Query keshi. Skill sotib olinsa kesh darhol
// serverdan qaytgan yangi kuchlar bilan almashadi.
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getCharacterStats, purchaseSkill } from "../services/db";
import { queryKeys } from "../services/queryClient";
import { EMPTY_STATS, type CharacterStats } from "../utils/characterStats";

const enabledFor = (uid?: string | null) => !!uid && uid !== "user-1";

export const characterStatsQuery = (uid: string) =>
  queryOptions<CharacterStats>({
    queryKey: queryKeys.characterStats(uid),
    queryFn: getCharacterStats,
    staleTime: 60_000,
    // Skill tugashi bilan kuch kamayadi — daqiqada bir yangilanadi
    refetchInterval: 60_000,
  });

export function useCharacterStats(uid?: string | null): { stats: CharacterStats; loading: boolean } {
  const q = useQuery({ ...characterStatsQuery(uid || ""), enabled: enabledFor(uid) });
  return { stats: q.data ?? EMPTY_STATS, loading: q.isPending && enabledFor(uid) };
}

export function useSkillPurchase(uid: string) {
  const qc = useQueryClient();
  return useCallback(async (skillId: string): Promise<number> => {
    const r = await purchaseSkill(skillId);
    qc.setQueryData(queryKeys.characterStats(uid), r.stats);
    return r.coins;
  }, [qc, uid]);
}
