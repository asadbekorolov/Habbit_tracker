import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAllTimeLogsQuery, useBadgeClaimsQuery, queryKeys } from './queries';
import { claimBadgeReward } from '../services/db';
import { useUser } from '../store/UserContext';
import { useLang } from '../store/LangContext';
import { useHaptics } from './useHaptics';
import { computeBadgeStats, evaluateBadges, summarizeBadgeRewards, type BadgeStats } from '../utils/badges';

const EMPTY_CLAIMS: ReadonlySet<string> = new Set();

/**
 * Nishonlar uchun statistika — barcha davrdagi loglardan (server
 * claim_badge_reward bilan bir xil hisob). Profil, Nishonlar sahifasi va
 * "Barcha nishonlar" oynasi shu bitta manbadan foydalanadi.
 * `rewards` — olinishi kutilayotgan va hali ochilmagan tanga mukofotlari.
 */
export function useBadgeStats(uid: string | null | undefined, score: number) {
  const logsQ = useAllTimeLogsQuery(uid);
  const claimsQ = useBadgeClaimsQuery(uid);
  const claimed = claimsQ.data ?? EMPTY_CLAIMS;
  const stats: BadgeStats = useMemo(
    () => computeBadgeStats(logsQ.data || [], score),
    [logsQ.data, score]
  );
  const badges = useMemo(() => evaluateBadges(stats, claimed), [stats, claimed]);
  // Olingan holat hali yuklanmagan bo'lsa, "Olish" tugmasini ko'rsatmaymiz —
  // aks holda allaqachon olingan mukofot bir lahza "kutmoqda" bo'lib ko'rinadi.
  const rewards = useMemo(() => {
    const s = summarizeBadgeRewards(badges);
    return claimsQ.isSuccess ? s : { ...s, readyIds: [], readyCoins: 0, readyXp: 0 };
  }, [badges, claimsQ.isSuccess]);
  const unlockedCount = badges.filter((b) => b.isUnlocked).length;
  return {
    stats, badges, claimed, claimsReady: claimsQ.isSuccess, rewards,
    unlockedCount, total: badges.length, isLoading: logsQ.isPending,
  };
}

/**
 * Nishon mukofotini olish (bitta yoki hammasini). Shart va miqdorni server
 * tekshiradi; bu yerda faqat natija (tanga, XP) profilga yoziladi.
 * `claiming` — hozir olinayotgan nishon ID'si yoki 'all'.
 */
export function useClaimBadgeRewards(uid: string | null | undefined) {
  const qc = useQueryClient();
  const { setProfile, updateCoins } = useUser();
  const { t } = useLang();
  const { notificationSuccess } = useHaptics();
  const [claiming, setClaiming] = useState<string | null>(null);

  const claim = useCallback(
    async (ids: readonly string[], key: string): Promise<boolean> => {
      if (!uid || ids.length === 0 || claiming) return false;
      setClaiming(key);
      let coins = 0;
      let xp = 0;
      let latest: { coins: number; score: number } | null = null;
      let error: string | null = null;
      try {
        // Ketma-ket: server har so'rovda foydalanuvchini qulflaydi.
        for (const id of ids) {
          try {
            const r = await claimBadgeReward(id);
            coins += r.rewardCoins;
            xp += r.rewardXp;
            latest = { coins: r.coins, score: r.score };
          } catch (e: any) {
            error = e?.message || t('svc_claim_error');
          }
        }
        if (latest) {
          const fresh = latest;
          updateCoins(fresh.coins);
          setProfile((p) => (p ? { ...p, coins: fresh.coins, score: fresh.score } : p));
          toast.success(
            t('badge_reward_toast').replace('{c}', String(coins)).replace('{x}', String(xp)),
            { duration: 4000 }
          );
          void notificationSuccess();
        }
        if (error) toast.error(error);
      } finally {
        await qc.invalidateQueries({ queryKey: queryKeys.badgeClaims(uid) });
        setClaiming(null);
      }
      return latest !== null;
    },
    [uid, claiming, qc, setProfile, updateCoins, t, notificationSuccess]
  );

  return { claim, claiming };
}
