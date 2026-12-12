import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import type { Profile } from '../services/supabase';
import { getMyProfile } from '../services/db';
import { habitSyncQueue, migrateLegacyPendingLogs } from '../services/habitSyncQueue';
import { clearQueryCache } from '../services/queryClient';
import { teardownUserDevice } from '../services/deviceTeardown';
import { isRegistrationComplete } from '../utils/registration';

const RECOVERY_KEY = 'pw_recovery_pending';

function readCachedProfile(userId: string): Profile | null {
  try {
    const raw = localStorage.getItem(`user_profile_${userId}`) || localStorage.getItem('user_profile_latest');
    const p = raw ? JSON.parse(raw) : null;
    return p && p.id === userId ? p : null;
  } catch {
    return null;
  }
}

interface UserContextType {
  profile: Profile | null;
  setProfile: React.Dispatch<React.SetStateAction<Profile | null>>;
  refreshUserProfile: () => Promise<void>;
  updateCoins: (newCoins: number) => void;
  loading: boolean;
  /** Supabase sessiyasi — yagona auth manbasi (ProtectedRoute shu yerdan o'qiydi). */
  session: Session | null;
  sessionLoading: boolean;
  /** Parolni tiklash havolasi orqali kirilgan (PASSWORD_RECOVERY yoki deep link). */
  isPasswordRecovery: boolean;
  setPasswordRecovery: (v: boolean) => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(() => {
    try {
      const cached = localStorage.getItem('user_profile_latest');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(() => !profile);

  const refreshUserProfile = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    const userId = user?.id;
    if (!userId) {
      setProfile(null);
      setLoading(false);
      return;
    }

    // O'z profili (shaxsiy ustunlar bilan) — get_my_profile() RPC.
    let data: Profile | null = null;
    try {
      data = await getMyProfile();
    } catch (e) {
      // Tarmoq/server xatosi — profil "yo'q" degani emas: keshdagisi qoladi
      // (avval null qilinardi — oflaynda ilova login'ga otib, Google
      // "ro'yxatni yakunlash" oynasi mavjud profil ustidan yozardi).
      console.warn('getMyProfile failed', e);
      setProfile((prev) => (prev && prev.id === userId ? prev : readCachedProfile(userId)));
      setLoading(false);
      return;
    }

    if (data && (data as any).is_banned) {
      await supabase.auth.signOut().catch(() => {});
      return;
    }

    if (data && isRegistrationComplete(user, data)) {
      setProfile(data);
      try {
        localStorage.setItem(`user_profile_${userId}`, JSON.stringify(data));
        localStorage.setItem('user_profile_latest', JSON.stringify(data));
      } catch { /* storage to'la */ }
    } else {
      // Profil yo'q yoki Google ro'yxati tugallanmagan — Login'dagi yakunlash oynasi
      setProfile(null);
      localStorage.removeItem('user_profile_latest');
    }
    setLoading(false);
  }, []);

  const updateCoins = useCallback((newCoins: number) => {
    setProfile(prev => {
      if (!prev) return null;
      const updated = { ...prev, coins: newCoins };
      localStorage.setItem(`user_profile_${prev.id}`, JSON.stringify(updated));
      localStorage.setItem('user_profile_latest', JSON.stringify(updated));
      return updated;
    });
  }, []);

  // Sinxronizatsiya navbati: foydalanuvchi aniqlanishi bilan saqlangan
  // belgilar darhol yuboriladi; chiqishda to'xtatiladi.
  // Boshqa akkauntga o'tilsa — oldingi foydalanuvchining keshi tozalanadi.
  // (Profil vaqtincha null bo'lishi — masalan oflaynda — keshni o'chirmaydi;
  // aniq chiqish App.handleLogout'da tozalanadi.)
  const prevUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevUserIdRef.current;
    if (prev && profile?.id && prev !== profile.id) void clearQueryCache();
    if (profile?.id) prevUserIdRef.current = profile.id;
    if (profile?.id) {
      habitSyncQueue.start(profile.id);
      migrateLegacyPendingLogs(profile.id);
    } else {
      habitSyncQueue.stop();
    }
  }, [profile?.id]);

  // Server javobidagi yangi balans/daraja darhol profilga yoziladi.
  useEffect(() => {
    const onSynced = (e: Event) => {
      const r = (e as CustomEvent).detail?.result;
      if (!r || typeof r.coins !== 'number') return;
      setProfile(prev => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          coins: r.coins,
          score: r.score ?? prev.score,
          total_xp: r.total_xp ?? prev.total_xp,
          current_level: r.level ?? prev.current_level,
        };
        try {
          localStorage.setItem(`user_profile_${prev.id}`, JSON.stringify(updated));
          localStorage.setItem('user_profile_latest', JSON.stringify(updated));
        } catch { /* storage to'la */ }
        return updated;
      });
    };
    window.addEventListener('habit-sync-success', onSynced);
    return () => window.removeEventListener('habit-sync-success', onSynced);
  }, []);

  // ─── Yagona auth tinglovchisi ────────────────────────────────────────
  // Ilovadagi YAGONA onAuthStateChange: sessiya, profil va parolni tiklash
  // holati shu yerda. App va ProtectedRoute faqat kontekstdan o'qiydi.
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  // Parolni tiklash holati saqlanadi: sahifa yangilansa yoki ilova yopilsa
  // ham yangi parol o'rnatilmaguncha ilovaga kirilmaydi
  const [isPasswordRecovery, setRecoveryState] = useState<boolean>(() => {
    try { return localStorage.getItem(RECOVERY_KEY) === '1'; } catch { return false; }
  });
  const setPasswordRecovery = useCallback((v: boolean) => {
    try { if (v) localStorage.setItem(RECOVERY_KEY, '1'); else localStorage.removeItem(RECOVERY_KEY); } catch { /* */ }
    setRecoveryState(v);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession()
      .then(({ data }) => { if (active) setSession(data.session); })
      .catch(() => {})
      .finally(() => { if (active) setSessionLoading(false); });
    // Profil INITIAL_SESSION hodisasida yuklanadi (obuna bo'lishi bilan keladi) —
    // alohida chaqiruv profilni ikki marta so'rardi.

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setSessionLoading(false);
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (nextSession?.user) {
        refreshUserProfile();
      } else {
        setProfile(null);
        localStorage.removeItem('user_profile_latest');
        setLoading(false);
        setPasswordRecovery(false);
      }
      // Sessiya tugadi (chiqish, muddati o'tdi, bloklandi) — qurilma tozalanadi
      if (event === 'SIGNED_OUT') {
        prevUserIdRef.current = null;
        setPasswordRecovery(false);
        void teardownUserDevice();
      }
    });

    return () => { active = false; subscription.unsubscribe(); };
  }, [refreshUserProfile, setPasswordRecovery]);

  return (
    <UserContext.Provider value={{ profile, setProfile, refreshUserProfile, updateCoins, loading, session, sessionLoading, isPasswordRecovery, setPasswordRecovery }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}

/**
 * Himoyalangan sahifalar uchun: joriy profil (doim mavjud).
 * App.renderLayout profil bo'lmasa sahifani chizmaydi (login'ga yo'naltiradi),
 * shuning uchun bu hook faqat profil yuklangandan keyin chaqiriladi.
 */
export function useProfile(): Profile {
  const { profile } = useUser();
  if (!profile) {
    throw new Error("useProfile: profil hali yuklanmagan (himoyalangan sahifadan tashqarida chaqirildi)");
  }
  return profile;
}
