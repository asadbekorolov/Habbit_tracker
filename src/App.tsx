import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BottomDock } from "./components/BottomDock";
import { Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { Capacitor } from "@capacitor/core";
import {
  LayoutGrid, ClipboardList, ListChecks, Users, BarChart3, User as UserIcon,
  Heart, MoreHorizontal, Trophy, ShieldAlert, X as CloseIcon,
  Wallet, Settings, Sun, Moon, Activity as ActivityIcon, Globe, TrendingUp, Bell as BellIcon, Loader2, CheckCheck, Flame, Zap,
  Coins, Plus, Home, CheckSquare, BookOpen
} from "lucide-react";
import { HabitIcon } from "./components/HabitIcon";
import { soundService } from "./services/soundService";
import { getLevel } from "./utils/levels";
import { Sidebar } from "./components/Sidebar";

import { NotificationBell } from "./components/NotificationBell";
import { App as CapacitorApp } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Dashboard } from "./features/dashboard/Dashboard";
import { DailyNotes } from "./features/dashboard/DailyNotes";

import { WeeklyReflection } from "./features/dashboard/WeeklyReflection";

import { supabase } from "./services/supabase";
import { getProfileById, signOutUser, touchLastSeen, computeHabitProgress, addHabit } from "./services/db";
import { useHabitsQuery, useDayLogsQuery, habitCache } from "./hooks/queries";
import { toDateStr } from "./utils/date";
import { CelebrationToast } from "./components/CelebrationToast";
import { useRoutineReminders } from "./hooks/useRoutineReminders";
import { useHabitReminders } from "./hooks/useHabitReminders";
import { setHabitReminder } from "./hooks/useHabitMutations";
import type { Profile } from "./services/supabase";
import { LangContext, buildLangValue, type Lang } from "./store/LangContext";
import { useIsSiteAdmin } from "./hooks/useIsSiteAdmin";
import { useUser } from "./store/UserContext";
import { MONTHS_FULL, DAYS_FULL, isLangLoaded, loadLang } from "./utils/i18n";
import { trackEvent } from "./utils/analytics";
import { toast } from "sonner";
import { st } from "./utils/serviceT";
import { AppToaster } from "./components/AppToaster";
import { useMobileLifecycle } from "./hooks/useMobileLifecycle";
import { useReferralAutoApply } from "./hooks/useReferralAutoApply";
import { HabitPackImportGate } from "./features/habits/HabitPackImportGate";
import { GroupInviteGate, GroupInviteRoute } from "./features/groups/GroupInviteGate";
import { IncomingPackLinks } from "./features/habits/IncomingPackLinks";
import { OpenInAppBanner } from "./features/habits/OpenInAppBanner";
import { nativeNotificationService } from "./services/nativeNotificationService";
import { initPush, flushPendingPushUnregister } from "./services/pushService";
import { teardownUserDevice } from "./services/deviceTeardown";
import { notificationService, NOTIF_PERMISSION_EVENT } from "./services/notificationService";
import { useHaptics } from "./hooks/useHaptics";
import { useStreakCelebration } from "./hooks/useStreakCelebration";
import { StreakPill } from "./components/streak/StreakPill";
import { StreakOverlay } from "./components/streak/StreakOverlay";

import { useQueryClient } from "@tanstack/react-query";
import { levelName } from "./utils/localizeData";
import { PermissionsPrimer } from "./components/PermissionsPrimer";

// Lazy-loaded routes for code splitting & instant rendering
const HabitsManager = lazy(() => import("./features/habits/HabitsManager").then(m => ({ default: m.HabitsManager })));
const Analytics = lazy(() => import("./features/analytics/Analytics").then(m => ({ default: m.Analytics })));
const SettingsPage = lazy(() => import("./features/profile/SettingsPage").then(m => ({ default: m.SettingsPage })));
const GlobalLeaderboardPage = lazy(() => import("./features/leaderboard/GlobalLeaderboardPage").then(m => ({ default: m.GlobalLeaderboardPage })));
const ProfilePage = lazy(() => import("./features/profile/ProfilePage").then(m => ({ default: m.ProfilePage })));
const Achievements = lazy(() => import("./features/profile/Achievements").then(m => ({ default: m.Achievements })));
const AdminPanel = lazy(() => import("./features/admin/AdminPanel").then(m => ({ default: m.AdminPanel })));
const GroupsPage = lazy(() => import("./features/groups/GroupsPage").then(m => ({ default: m.GroupsPage })));
// Kirishdan keyin qaytiladigan sahifa (faqat /family va /school havolalari)
const POST_LOGIN_KEY = "post_login_redirect";
function peekPostLogin(): string {
  try {
    const saved = sessionStorage.getItem(POST_LOGIN_KEY);
    if (saved && /^\/(family|school)\?/.test(saved)) return saved;
  } catch { /* yo'q */ }
  return "/dashboard";
}
const FamilyPage = lazy(() => import("./features/family/FamilyPage").then(m => ({ default: m.FamilyPage })));
const SchoolPage = lazy(() => import("./features/school/SchoolPage").then(m => ({ default: m.SchoolPage })));
const EditProfilePage = lazy(() => import("./features/profile/EditProfilePage").then(m => ({ default: m.EditProfilePage })));
const HealthPage = lazy(() => import("./features/habits/HealthPage").then(m => ({ default: m.HealthPage })));
const JournalPage = lazy(() => import("./pages/JournalPage").then(m => ({ default: m.JournalPage })));
const Store = lazy(() => import("./pages/Store").then(m => ({ default: m.Store })));
// Ilova ochilishida kerak bo'lmaydigan ekranlar va modallar ham alohida bo'lak.
const LoginPage = lazy(() => import("./features/auth/LoginPage").then(m => ({ default: m.LoginPage })));
const AuthCallback = lazy(() => import("./features/auth/AuthCallback").then(m => ({ default: m.AuthCallback })));
const ResetPasswordPage = lazy(() => import("./features/auth/ResetPasswordPage").then(m => ({ default: m.ResetPasswordPage })));
const LevelUpToast = lazy(() => import("./components/LevelUpToast").then(m => ({ default: m.LevelUpToast })));
const PublicProfileModal = lazy(() => import("./components/PublicProfileModal").then(m => ({ default: m.PublicProfileModal })));
const AddHabitModal = lazy(() => import("./components/AddHabitModal").then(m => ({ default: m.AddHabitModal })));
const BiometricsOnboardingModal = lazy(() => import("./components/BiometricsOnboardingModal").then(m => ({ default: m.BiometricsOnboardingModal })));

function ScreenSkeleton() {
  return (
    <div className="w-full max-w-2xl mx-auto space-y-4 animate-pulse pt-2">
      <div className="h-28 bg-slate-800/50 rounded-3xl w-full border border-white/5" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-24 bg-slate-800/40 rounded-2xl w-full" />
        <div className="h-24 bg-slate-800/40 rounded-2xl w-full" />
      </div>
      <div className="h-44 bg-slate-800/40 rounded-3xl w-full" />
    </div>
  );
}


export default function App() {
  const queryClient = useQueryClient();
  const [lang, setLang] = useState<Lang>(() => {
    try { return (localStorage.getItem("lang") as Lang) || "uz"; } catch { return "uz"; }
  });
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [completedToday, setCompletedToday] = useState(0);
  const [totalHabits, setTotalHabits] = useState(0);

  const [showAddHabitModal, setShowAddHabitModal] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [showBiometricsOnboarding, setShowBiometricsOnboarding] = useState(false);

  const { profile, setProfile, refreshUserProfile, loading: userLoading, isPasswordRecovery: isResettingPassword, setPasswordRecovery: setIsResettingPassword } = useUser();
  // Admin Panel — faqat asadbekorolov0@gmail.com (bazada ham: 051_admin_email_guard.sql)
  const isAdmin = useIsSiteAdmin();
  // Kunlik seriya: tepa paneldagi olov va kunning birinchi odatidagi nishonlash
  const streakCtl = useStreakCelebration(profile?.id);

  const [allDoneToast, setAllDoneToast] = useState(false);
  const [streakToast, setStreakToast] = useState<{ name: string; emoji: string; days: number } | null>(null);
  const [showLevelToast, setShowLevelToast] = useState(false);
  const [prevLevel, setPrevLevel] = useState<number | null>(null);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  // Biometrics Onboarding popup trigger (only for new registrations / uncompleted first visits)
  useEffect(() => {
    if (!profile) {
      setShowBiometricsOnboarding(false);
      return;
    }

    const isCompleted = localStorage.getItem(`biometrics_completed_${profile.id}`) === 'true';
    const hasAllFields = !!(profile.birth_date && profile.height_cm && profile.weight_kg);

    if (hasAllFields) {
      try {
        localStorage.setItem(`biometrics_completed_${profile.id}`, 'true');
      } catch {}
      setShowBiometricsOnboarding(false);
    } else if (!isCompleted) {
      setShowBiometricsOnboarding(true);
    } else {
      setShowBiometricsOnboarding(false);
    }
  }, [profile?.id, profile?.birth_date, profile?.height_cm, profile?.weight_kg]);

  // Dynamic Keyboard Visibility listener to hide bottom dock while typing
  useEffect(() => {
    let showListener: any;
    let hideListener: any;

    if (Capacitor.isNativePlatform()) {
      import('@capacitor/keyboard').then(({ Keyboard }) => {
        showListener = Keyboard.addListener('keyboardWillShow', () => setIsKeyboardVisible(true));
        hideListener = Keyboard.addListener('keyboardWillHide', () => setIsKeyboardVisible(false));
      }).catch(() => {});
    }

    const handleResize = () => {
      if (window.visualViewport) {
        setIsKeyboardVisible(window.visualViewport.height < window.innerHeight - 150);
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
    }

    return () => {
      showListener?.then?.((h: any) => h.remove());
      hideListener?.then?.((h: any) => h.remove());
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
      }
    };
  }, []);

  useEffect(() => {
    notificationService.createNotificationChannel();

    // Auth hodisalari (sessiya, PASSWORD_RECOVERY) — UserContext'dagi yagona
    // tinglovchida. Bu yerda faqat Capacitor deep link'lari.
    const handleAuthUrl = async (rawUrl: string) => {
      if (!rawUrl) return;
      const isAuthLink =
        rawUrl.startsWith('com.idrok.app://') ||
        rawUrl.includes('auth-callback') ||
        rawUrl.includes('auth/callback') ||
        rawUrl.includes('login-callback') ||
        rawUrl.includes('reset-password');
      if (!isAuthLink) return;

      // Parolni tiklash havolasi: sessiya o'rnatilishidan OLDIN belgilanadi —
      // aks holda SIGNED_IN foydalanuvchini yangi parolsiz ilovaga kiritardi
      const isRecovery = rawUrl.includes('reset-password') || rawUrl.includes('type=recovery');
      if (isRecovery) setIsResettingPassword(true);

      try {
        await Browser.close();
      } catch (_) {}

      const normalizedUrl = rawUrl.replace('com.idrok.app://', 'https://idrok.app/');
      let parsedUrl: URL | null = null;
      try {
        parsedUrl = new URL(normalizedUrl);
      } catch {}
      if (!parsedUrl) return;

      if (parsedUrl.hash) {
        const hashParams = new URLSearchParams(parsedUrl.hash.substring(1));
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          // Muvaffaqiyatda SIGNED_IN hodisasi profilni o'zi yangilaydi.
          if (error) {
            console.error('Failed to set Supabase session from hash:', error.message);
            if (isRecovery) setIsResettingPassword(false);
            toast.error(st('auth_link_expired'));
          }
          return;
        }
      }

      const code = parsedUrl.searchParams.get('code');
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          console.error('Failed to exchange code for session:', error.message);
          if (isRecovery) setIsResettingPassword(false);
          toast.error(st('auth_link_expired'));
        }
      } else if (isRecovery && (parsedUrl.searchParams.get('error') || parsedUrl.hash.includes('error='))) {
        // Muddati o'tgan / ishlatilgan havola
        setIsResettingPassword(false);
        toast.error(st('auth_link_expired'));
      }
    };

    const urlListener = CapacitorApp.addListener('appUrlOpen', (data) => { void handleAuthUrl(data.url); });
    // Ilova yopiq bo'lganda havola bosilsa — appUrlOpen kelmasligi mumkin
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.getLaunchUrl().then((r) => { if (r?.url) void handleAuthUrl(r.url); }).catch(() => {});
    }

    return () => {
      urlListener.then(l => l.remove());
    };
  }, [setIsResettingPassword]);

  // Mobile lifecycle management (status bar, hardware back button, health sync)
  useMobileLifecycle({ profileId: profile?.id });

  // Taklif havolasi (?ref=KOD) bilan kelgan bo'lsa — kirgandan keyin kod qo'llanadi
  useReferralAutoApply();

  // Navbat serverdan haqiqiy balans/darajani qaytarganda header'dagi
  // optimistik qiymatlarni server qiymati bilan almashtiramiz.
  useEffect(() => {
    const onSynced = (e: Event) => {
      const r = (e as CustomEvent).detail?.result;
      if (!r || typeof r.coins !== 'number') return;
      setProfile((prev) => prev ? {
        ...prev,
        coins: r.coins,
        score: r.score ?? prev.score,
        total_xp: r.total_xp ?? prev.total_xp,
        current_level: r.level ?? prev.current_level,
      } : prev);
    };
    window.addEventListener('habit-sync-success', onSynced);
    return () => window.removeEventListener('habit-sync-success', onSynced);
  }, []);

  const currentPath = location.pathname.substring(1);

  // "groups/<id>" -> "groups" (pastki menyu va analitika uchun bo'lim nomi)
  const activeTab = currentPath.split("/")[0] || "dashboard";
  const setActiveTab = (tabId: string) => {
    if (tabId !== activeTab) {
      soundService.play('tab_click');
    }
    navigate(`/${tabId}`);
  };

  const completedTodayRef = useRef(completedToday);
  completedTodayRef.current = completedToday;
  const totalHabitsRef = useRef(totalHabits);
  totalHabitsRef.current = totalHabits;
  const entryScreenRef = useRef<string | null>(null);
  const exitTrackedRef = useRef(false);


  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
      const dismissed = sessionStorage.getItem("pwa-install-dismissed");
      if (!dismissed) setShowInstallBanner(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    document.body.style.fontFamily = "'Inter', -apple-system, BlinkMacSystemFont, sans-serif";

    if (profile) {
      if (prevLevel === null) {
        const currentLevel = getLevel(profile.score || 0).level;
        const savedLevel = localStorage.getItem(`last_known_level_${profile.id}`);
        setPrevLevel(savedLevel ? Number(savedLevel) : currentLevel);
        if (!savedLevel) {
          localStorage.setItem(`last_known_level_${profile.id}`, String(currentLevel));
        }
      }

      if (location.pathname === "/login" || location.pathname === "/") {
        const next = peekPostLogin();
        try { sessionStorage.removeItem(POST_LOGIN_KEY); } catch { /* yo'q */ }
        navigate(next);
      }
      touchLastSeen();
    }
  }, [profile?.id]);

  // Bugungi progress — React Query keshidan (navbatdagi belgilar bilan).
  const todayStr = toDateStr();
  const { data: statsHabits } = useHabitsQuery(profile?.id);
  const { data: statsTodayLogs } = useDayLogsQuery(profile?.id, todayStr);
  // Kun tartibi eslatmalari qurilmada doim joyida tursin
  useRoutineReminders(profile?.id, lang);
  // Kunlik eslatma va odat eslatmalari (til, odatlar, ruxsat o'zgarsa — qayta moslanadi)
  useHabitReminders(profile?.id, lang);
  useEffect(() => {
    if (!statsHabits || !statsTodayLogs) return;
    const { completed, total } = computeHabitProgress(statsHabits, statsTodayLogs);
    setTotalHabits(total);
    setCompletedToday(completed);
  }, [statsHabits, statsTodayLogs]);

  useEffect(() => {
    if (!profile || prevLevel === null) return;
    const currentLevel = getLevel(profile.score || 0).level;
    if (currentLevel > prevLevel) {
      setShowLevelToast(true);
      setPrevLevel(currentLevel);
      localStorage.setItem(`last_known_level_${profile.id}`, String(currentLevel));
      soundService.play('streak_levelup');
    } else if (currentLevel < prevLevel) {
      setPrevLevel(currentLevel);
      localStorage.setItem(`last_known_level_${profile.id}`, String(currentLevel));
    }
  }, [profile?.score, prevLevel, profile?.id]);

  useEffect(() => {
    if (!profile) return;
    trackEvent('screen_view', { screen: activeTab }, profile.id);
    refreshUserProfile();

    if (entryScreenRef.current === null) {
      entryScreenRef.current = activeTab;
    } else if (!exitTrackedRef.current && activeTab !== entryScreenRef.current) {
      exitTrackedRef.current = true;
      trackEvent('first_screen_exit', { from_screen: entryScreenRef.current, to_screen: activeTab }, profile.id);
    }
  }, [activeTab, profile?.id]);

  // Android push (G13): kirgandan keyin token, til o'zgarsa — yangilanadi
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  useEffect(() => {
    if (!profile?.id) return;
    const start = () => { initPush({ lang, onOpen: (link) => navigateRef.current(`/${link}`) }); };
    start();
    // Ruxsat keyinroq berilsa (birinchi ishga tushish oynasi, Sozlamalar) — token olinadi
    window.addEventListener(NOTIF_PERMISSION_EVENT, start);
    return () => window.removeEventListener(NOTIF_PERMISSION_EVENT, start);
  }, [profile?.id, lang]);

  // Oflayn chiqishda serverda qolgan push tokeni — birinchi imkoniyatda o'chiriladi
  useEffect(() => { void flushPendingPushUnregister(); }, []);

  // Telefon eslatmasi bosildi — tegishli sahifa (odat eslatmasi → Bosh sahifa)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle: { remove: () => void } | null = null;
    let gone = false;
    (async () => {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      const h = await LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
        const link = String(a.notification?.extra?.link ?? "");
        if (link.includes(":") || link.includes("//")) return;
        navigateRef.current(`/${link || "dashboard"}`);
      });
      if (gone) h.remove(); else handle = h;
    })().catch(() => {});
    return () => { gone = true; handle?.remove(); };
  }, []);

  useEffect(() => {
    if (!profile) return;
    const handler = () => {
      if (document.visibilityState === "hidden" && !exitTrackedRef.current) {
        exitTrackedRef.current = true;
        trackEvent('first_screen_exit', { from_screen: entryScreenRef.current, to_screen: null, reason: "backgrounded_or_closed" }, profile.id);
      }
    };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, [profile?.id]);


  const handleLogin = (p: Profile) => {
    entryScreenRef.current = null;
    exitTrackedRef.current = false;
    setProfile(p);
    setPrevLevel(getLevel(p.score || 0).level);
    touchLastSeen();
    const next = peekPostLogin();
    try { sessionStorage.removeItem(POST_LOGIN_KEY); } catch { /* yo'q */ }
    navigate(next);
  };

  const handleProfileUpdate = (newProfile: Profile) => {
    setProfile(newProfile);
  };

  const handleLogout = async () => {
    // Sessiya hali bor paytda: push yozuvi serverdan o'chadi, eslatmalar,
    // vidjet va kesh tozalanadi (SIGNED_OUT ham shuni chaqiradi — ikkinchisi bo'sh)
    await teardownUserDevice();
    try {
      await signOutUser();
    } catch (e) {
      console.warn("Logout warning:", e);
    }
    setProfile(null);
    localStorage.removeItem("user_profile_latest");
    navigate("/login", { replace: true });
  };

  const handleLangChange = (l: Lang) => {
    setLang(l);
    localStorage.setItem("lang", l);
  };

  const handleUserClick = (userId: string) => setViewingUserId(userId);

  // Tabrik faqat foydalanuvchi oxirgi odatni shu yerda belgilaganda chiqadi:
  // ilova ochilgandagi birinchi holat (hammasi allaqachon bajarilgan bo'lsa ham)
  // faqat boshlang'ich nuqta. Bir kunda bir martadan ko'p emas.
  const allDoneBaselineRef = useRef<string | null>(null);
  const handleCompletedChange = (completed: number, total: number) => {
    const today = toDateStr();
    const wasAllDone = completedToday === totalHabits && totalHabits > 0;
    const nowAllDone = completed === total && total > 0;
    setCompletedToday(completed);
    setTotalHabits(total);
    if (allDoneBaselineRef.current !== today) {
      allDoneBaselineRef.current = today;
      return;
    }
    if (!wasAllDone && nowAllDone && localStorage.getItem("all_done_celebrated") !== today) {
      localStorage.setItem("all_done_celebrated", today);
      setAllDoneToast(true);
    }
  };
  const closeAllDoneToast = useCallback(() => setAllDoneToast(false), []);
  const closeStreakToast = useCallback(() => setStreakToast(null), []);

  const handleScoreChange = (delta: number) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return { ...prev, score: Math.max(0, (prev.score || 0) + delta) };
    });
  };

  function handleStreakMilestone(name: string, emoji: string, days: number) {
    setStreakToast({ name, emoji, days });
    soundService.play('streak_levelup');
  }

  // ru/en lug'ati alohida bo'lak: tanlanganda yuklanadi, so'ng qayta chiziladi.
  const [, setLangLoadedTick] = useState(0);
  useEffect(() => {
    if (isLangLoaded(lang)) return;
    let alive = true;
    loadLang(lang).then(() => { if (alive) setLangLoadedTick((n) => n + 1); });
    return () => { alive = false; };
  }, [lang]);

  const langVal = buildLangValue(lang);
  const t = langVal.t;

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? t('greeting_morning') : hour < 17 ? t('greeting_afternoon') : t('greeting_evening');

  const renderLayout = (contentNode: React.ReactNode) => {
    try {
      if (!profile) {
        // Tizimga kirmagan ota-ona /family?code=... havolasini ochdi — kod kirishdan keyin yo'qolmasin
        if (/^\/(family|school)$/.test(location.pathname) && location.search) {
          try { sessionStorage.setItem(POST_LOGIN_KEY, location.pathname + location.search); } catch { /* yo'q */ }
        }
        return <Navigate to="/login" replace />;
      }

      return (
        <div className="flex min-h-screen w-full bg-background">
          <Sidebar activeTab={activeTab} onTabChange={setActiveTab} profile={profile} onProfileClick={() => setActiveTab("profile")} />

          <div className="flex-1 flex flex-col min-w-0">
            {/* Header */}
            <header
              className="sticky top-0 z-40 w-full glass border-b border-border px-4 py-3 pb-4"
              style={{
                paddingTop: "calc(0.75rem + env(safe-area-inset-top, 16px))",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <button
                    onClick={() => setActiveTab("profile")}
                    className="active:scale-95 transition-transform shrink-0"
                  >
                    {profile.avatar_url ? (
                      <div className="w-10 h-10 rounded-2xl border-2 border-primary/20 overflow-hidden shadow-sm flex-shrink-0">
                        <img
                          src={profile.avatar_url}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-10 h-10 rounded-2xl bg-primary/10 border-2 border-primary/20 flex items-center justify-center font-bold text-primary text-sm shadow-sm flex-shrink-0">
                        {(profile.display_name || profile.full_name || 'A')[0].toUpperCase()}
                      </div>
                    )}
                  </button>
                  {/* Tor ekranda (<400px) olov, tanga va daraja uchun joy bo'shatiladi */}
                  <div className="text-left min-w-0 hidden min-[400px]:block">
                    <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground whitespace-nowrap truncate">
                      {greeting}
                    </p>
                    <p className="text-sm font-bold truncate">
                      {(profile.display_name || profile.full_name || "User").split(" ")[0]}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Kunlik seriya — doim ko'rinib turadi */}
                  <StreakPill streak={streakCtl.streak} onClick={streakCtl.openInfo} />

                  {/* Coins Pill */}
                  <button
                    type="button"
                    onClick={() => setActiveTab("store")}
                    aria-label={langVal.t("hdr_coins_aria").replace("{n}", String(profile.coins || 0))}
                    className="flex items-center gap-1 px-2.5 h-9 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-500/20 transition-all active:scale-95 cursor-pointer whitespace-nowrap"
                  >
                    <Coins size={14} className="fill-amber-500/20" />
                    <span className="text-xs font-black font-mono tracking-tight">{profile.coins || 0}</span>
                  </button>

                  {/* Level badge pill */}
                  {(() => {
                    const lv = getLevel(profile.score || 0);
                    return (
                      <button
                        onClick={() => setActiveTab("achievements")}
                        aria-label={langVal.t("hdr_level_aria").replace("{n}", String(lv.level))}
                        className="flex items-center gap-1 pl-1 pr-2.5 h-9 rounded-full bg-primary/10 border border-primary/20 transition-all hover:bg-primary/20 active:scale-95 whitespace-nowrap"
                        style={{ color: lv.color }}
                      >
                        <div className="w-5 h-5 rounded-full flex items-center justify-center bg-white/10 overflow-hidden">
                          <HabitIcon emoji={lv.icon} size={10} noWrapper />
                        </div>
                        <span className="text-[11px] font-black font-mono tracking-tight">LVL {lv.level}</span>
                      </button>
                    );
                  })()}

                  <NotificationBell profile={profile} onNavigate={setActiveTab} onUserClick={handleUserClick} />
                </div>
              </div>

              {/* XP Progress Bar below header content */}
              <div className="mt-3">
                 {(() => {
                    const lv = getLevel(profile.score || 0);
                    const nextThresh = lv.next || (profile.score || 0);
                    const percent = lv.next ? Math.min(100, Math.round(((profile.score || 0) - lv.prevThreshold) / (nextThresh - lv.prevThreshold) * 100)) : 100;
                    return (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                          <span>{levelName(t, lv.level)}</span>
                          <span>{profile.score || 0} / {nextThresh} XP</span>
                        </div>
                        <div className="h-1 w-full bg-secondary rounded-full overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${percent}%` }}
                            className="h-full bg-gradient-to-r from-primary to-emerald-400 rounded-full"
                          />
                        </div>
                      </div>
                    );
                 })()}
              </div>

            </header>

            {/* Content */}
            <main className="flex-1 px-4 pt-4 pb-36 md:pb-4 overflow-y-auto bg-background app-main-padding">
              <AnimatePresence mode="wait">
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3 }}
                  className="w-full max-w-2xl mx-auto"
                >
                  <Suspense fallback={<ScreenSkeleton />}>
                    {contentNode}
                  </Suspense>
                </motion.div>
              </AnimatePresence>
            </main>
          </div>

          {/* Dock ostidagi bo'shliqni yopuvchi qatlam: skroll paytida kontent
              dock atrofidan ko'rinib qolmasligi uchun */}
          {!isKeyboardVisible && (
            <div
              aria-hidden="true"
              className="fixed bottom-0 inset-x-0 z-30 md:hidden pointer-events-none bg-gradient-to-t from-app via-app/95 to-transparent"
              style={{ height: "calc(7rem + env(safe-area-inset-bottom))" }}
            />
          )}

          {/* Mobile floating bottom navigation (Icon-Only Minimalist Dock) - Dynamically hidden when virtual keyboard opens */}
          {!isKeyboardVisible && (
            <BottomDock activeTab={activeTab} search={location.search} onNavigate={setActiveTab} />
          )}

          {/* Tabriklar: pastda, menyu ustida */}
          <AnimatePresence>
            {allDoneToast && (
              <CelebrationToast
                key="all-done"
                tone="emerald"
                icon={CheckCheck}
                title={t("celebrate_all_done_title")}
                subtitle={t("celebrate_all_done_sub")}
                badge={`${totalHabits}/${totalHabits}`}
                duration={3500}
                onClose={closeAllDoneToast}
              />
            )}
            {streakToast && !allDoneToast && (
              <CelebrationToast
                key={`streak-${streakToast.name}-${streakToast.days}`}
                tone="orange"
                icon={Flame}
                title={t("celebrate_streak_title").replace("{n}", String(streakToast.days))}
                subtitle={t("celebrate_streak_sub").replace("{name}", streakToast.name)}
                duration={4000}
                onClose={closeStreakToast}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {streakCtl.mode && (
              <StreakOverlay key="streak-overlay" mode={streakCtl.mode} streak={streakCtl.streak} onClose={streakCtl.close} />
            )}
          </AnimatePresence>

          {showLevelToast && profile && (
            <Suspense fallback={null}>
              <LevelUpToast
                level={getLevel(profile.score || 0).level}
                levelName={levelName(t, getLevel(profile.score || 0).level)}
                onClose={() => setShowLevelToast(false)}
              />
            </Suspense>
          )}

          {/* PWA Install Banner */}
          {showInstallBanner && (
            <div
              className="fixed inset-x-4 mx-auto max-w-sm bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-6 z-50 flex items-center gap-3 rounded-[22px] border border-emerald-400/25 bg-slate-900/95 backdrop-blur-xl pl-2.5 pr-1.5 py-2 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.7)]"
              style={{ animation: "pwaIn 0.4s ease" }}
            >
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-emerald-500/15 text-emerald-400">
                <Zap size={18} strokeWidth={2.5} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold" style={{ color: "var(--foreground)" }}>
                  {t('pwa_install_title')}
                </p>
                <p className="text-[10px]" style={{ color: "var(--muted-foreground)" }}>
                  {t('pwa_install_sub')}
                </p>
              </div>
              <button
                onClick={async () => {
                  if (!installPrompt) return;
                  installPrompt.prompt();
                  const { outcome } = await installPrompt.userChoice;
                  if (outcome === "accepted") setInstallPrompt(null);
                  setShowInstallBanner(false);
                  sessionStorage.setItem("pwa-install-dismissed", "1");
                }}
                className="h-10 px-4 rounded-2xl text-sm font-semibold shrink-0 bg-emerald-500/15 text-emerald-300 active:scale-95 transition-transform"
              >
                {t('pwa_install_btn')}
              </button>
              <button
                onClick={() => {
                  setShowInstallBanner(false);
                  sessionStorage.setItem("pwa-install-dismissed", "1");
                }}
                aria-label={t('close')}
                data-modal-close-trigger
                className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 text-slate-400 active:scale-95 transition-transform"
              >
                <CloseIcon size={18} />
              </button>
            </div>
          )}

          <style>{`
            @keyframes pwaIn {
              from { opacity: 0; transform: translateY(16px); }
              to   { opacity: 1; transform: translateY(0); }
            }
          `}</style>
          <style>{`
            input[type="range"]::-webkit-slider-thumb {
              -webkit-appearance: none; width: 16px; height: 16px;
              border-radius: 50%; background: white; cursor: pointer;
              box-shadow: 0 1px 4px rgba(0,0,0,0.3); border: 2px solid rgba(0,0,0,0.1);
            }
            ::-webkit-scrollbar { width: 4px; height: 4px; }
            ::-webkit-scrollbar-track { background: transparent; }
            ::-webkit-scrollbar-thumb { background: rgba(139,148,158,0.3); border-radius: 4px; }
          `}</style>
        </div>
      );
    } catch (e: any) {
      console.error("Layout Render Error:", e);
      return (
        <div className="p-10 text-center text-white bg-app min-h-screen flex flex-col items-center justify-center">
          <h1 className="text-xl font-bold mb-4">{t("prf_render_error")}</h1>
          <div className="w-full max-w-md text-left bg-black/40 p-4 rounded-xl border border-red-500/20 overflow-auto max-h-96">
            <p className="text-red-400 text-xs font-mono whitespace-pre-wrap">
              {e?.toString()}
              {"\n\n"}
              {e?.stack}
            </p>
          </div>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 px-6 py-2 bg-primary text-white font-bold rounded-xl active:scale-95 transition-transform"
          >
            {t("crash_reload")}
          </button>
        </div>
      );
    }

  };

  if (userLoading && !profile) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-app">
        <Loader2 size={32} className="animate-spin text-emerald-400" />
      </div>
    );
  }

  if (isResettingPassword) {
    return (
      <LangContext.Provider value={langVal}>
        <AppToaster />
        <Suspense fallback={<ScreenSkeleton />}>
          <ResetPasswordPage
            onComplete={() => { setIsResettingPassword(false); navigate("/dashboard", { replace: true }); }}
            onCancel={() => { setIsResettingPassword(false); void handleLogout(); }}
          />
        </Suspense>
      </LangContext.Provider>
    );
  }

  return (
    <LangContext.Provider value={langVal}>
      <AppToaster />
      {/* Havola / idrok:// / .idrok fayl bilan kelgan to'plam — kirgach qabul qilish oynasi */}
      <IncomingPackLinks />
      <OpenInAppBanner />
      {profile && <HabitPackImportGate />}
      {profile && <GroupInviteGate />}
      <Routes>
        <Route path="/login" element={
          profile ? <Navigate to={peekPostLogin()} replace /> : (
            <Suspense fallback={<ScreenSkeleton />}>
              <LoginPage onLogin={handleLogin} onLangChange={handleLangChange} />
            </Suspense>
          )
        } />
        <Route path="/g/:code" element={<GroupInviteRoute />} />
        <Route path="/auth/callback" element={
          <Suspense fallback={<ScreenSkeleton />}>
            <AuthCallback />
          </Suspense>
        } />
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={renderLayout(<Dashboard completedToday={completedToday} totalHabits={totalHabits} onNavigate={setActiveTab} onCompletedChange={handleCompletedChange} onUserClick={handleUserClick} onProfileUpdate={handleProfileUpdate} onOpenStreak={streakCtl.openInfo} />)} />
          <Route path="/habits" element={renderLayout(<HabitsManager />)} />
          <Route path="/journal" element={renderLayout(
            <JournalPage
              onCompletedChange={handleCompletedChange}
              onScoreChange={handleScoreChange}
              onStreakMilestone={handleStreakMilestone}
            />
          )} />
          <Route path="/logs" element={<Navigate to="/journal" replace />} />
          {/* Lenta (boshqalarning kunlik odatlari) maxfiylik uchun olib tashlandi */}
          <Route path="/feed" element={<Navigate to="/dashboard" replace />} />
          <Route path="/groups" element={renderLayout(<GroupsPage onUserClick={handleUserClick} />)} />
          {/* Guruh ichi — alohida sahifa: Android "Orqaga" ro'yxatga qaytaradi */}
          <Route path="/groups/:groupId" element={renderLayout(<GroupsPage onUserClick={handleUserClick} />)} />
          <Route path="/achievements" element={renderLayout(<Achievements />)} />
          <Route path="/analytics" element={renderLayout(
            <div className="max-w-2xl">
              <Analytics
                completedToday={completedToday}
                totalHabits={totalHabits}
                onUserClick={handleUserClick}
                onProfileUpdate={handleProfileUpdate}
              />
            </div>
          )} />
          <Route path="/admin" element={renderLayout(profile && isAdmin ? <AdminPanel profile={profile} /> : <Navigate to="/dashboard" replace />)} />
          <Route path="/profile" element={renderLayout(
            profile ? (
              <ProfilePage onNavigate={setActiveTab} onUserClick={handleUserClick} onLogout={handleLogout} lang={lang} onLangChange={handleLangChange} onProfileUpdate={handleProfileUpdate} />
            ) : (
              <div className="flex items-center justify-center h-64">
                <Loader2 size={24} className="animate-spin" style={{ color: "var(--neon-green)" }} />
              </div>
            )
          )} />
          <Route path="/edit-profile" element={renderLayout(<EditProfilePage onProfileUpdate={handleProfileUpdate} onBack={() => navigate("/profile", { replace: true })} />)} />
          <Route path="/leaderboard" element={renderLayout(<GlobalLeaderboardPage onUserClick={handleUserClick} />)} />
          <Route path="/health" element={renderLayout(<HealthPage />)} />
          <Route path="/store" element={renderLayout(<Store onProfileUpdate={handleProfileUpdate} />)} />
          <Route path="/family" element={renderLayout(<FamilyPage />)} />
          <Route path="/school" element={renderLayout(<SchoolPage />)} />
          <Route path="/shop" element={<Navigate to="/store" replace />} />
          <Route path="/settings" element={renderLayout(<SettingsPage onProfileUpdate={handleProfileUpdate} onLogout={handleLogout} onNavigate={setActiveTab} lang={lang} onLangChange={handleLangChange} />)} />
        </Route>
        {/* Noma'lum manzil (masalan /reset-password dan keyin) — bo'sh ekran emas */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <Suspense fallback={null}>
      {viewingUserId && profile && (
        <PublicProfileModal
          key={viewingUserId}
          viewingId={viewingUserId}
          myProfile={profile}
          onClose={() => setViewingUserId(null)}
        />
      )}

      {showAddHabitModal && profile && (
        <AddHabitModal
          isOpen={showAddHabitModal}
          onClose={() => setShowAddHabitModal(false)}
          onAdd={async (habitData) => {
            try {
              const habit = await addHabit(
                profile.id,
                habitData.name,
                habitData.emoji,
                habitData.type,
                habitData.target_value,
                habitData.unit,
                habitData.scheduledStart,
                habitData.scheduledEnd,
                habitData.description
              );
              if (habitData.reminder && habit?.id) {
                // Odat yaratildi — eslatma qo'yilmasa (ruxsat yo'q) xato emas
                await setHabitReminder(habit.id, habitData.reminder, profile.id).catch((e) => console.warn("reminder", e));
              }
              habitCache.added(queryClient, profile.id, habit);
              setShowAddHabitModal(false);
              toast.success(t("prf_habit_added"));
            } catch (err: any) {
              toast.error(err?.message || t("prf_habit_add_error"));
            }
          }}
        />
      )}

      {/* Birinchi ishga tushganda: uyqu va ekran vaqti ruxsatlari (bir marta) */}
      <PermissionsPrimer enabled={!!profile && !showBiometricsOnboarding} />

      {profile && showBiometricsOnboarding && (
        <BiometricsOnboardingModal
          isOpen={showBiometricsOnboarding}
          profile={profile}
          onProfileUpdate={(updated) => {
            if (profile?.id) {
              try {
                localStorage.setItem(`biometrics_completed_${profile.id}`, 'true');
              } catch {}
            }
            setShowBiometricsOnboarding(false);
            handleProfileUpdate(updated);
          }}
          onClose={() => {
            if (profile?.id) {
              try {
                localStorage.setItem(`biometrics_completed_${profile.id}`, 'true');
              } catch {}
            }
            setShowBiometricsOnboarding(false);
          }}
          allowDismiss={true}
        />
      )}
      </Suspense>
    </LangContext.Provider>
  );
}
