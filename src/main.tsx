
  import { createRoot } from "react-dom/client";
  import { QueryClientProvider } from "@tanstack/react-query";
  import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
  import { queryClient, queryPersister, CACHE_MAX_AGE, CACHE_BUSTER, shouldPersistQuery, clearQueryCache } from "./services/queryClient";
  import { BrowserRouter } from "react-router-dom";
  import React, { Component, ErrorInfo, ReactNode } from "react";
  import App from "./App.tsx";
  import "./styles/index.css";
  import { Capacitor } from "@capacitor/core";
  import { capturePendingReferral } from "./utils/referral";
  import { capturePendingPack } from "./utils/habitPack";
  import { themeService } from "./services/themeService";
  import { AlertTriangle } from "lucide-react";
  import { getT, type Lang } from "./utils/i18n";

  // Foydalanuvchi tanlagan ranglar — birinchi chizishdan oldin
  themeService.init();

  // Global polyfill/guard to prevent "TypeError: Illegal constructor" for Web Notifications in Android WebViews
  if (typeof window !== 'undefined' && Capacitor.getPlatform() === 'android') {
    const win = window as any;
    if (win.Notification && typeof win.Notification !== 'function') {
      console.warn("Fixing non-constructor window.Notification in Android WebView");
      win.Notification = undefined;
    }
  }

  class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; error: Error | null }> {
    constructor(props: { children: ReactNode }) {
      super(props);
      this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error) {
      return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
      console.error("App Crash Error:", error);
      console.error("Error Info:", errorInfo);
    }

    render() {
      if (this.state.hasError) {
        // Chegara LangContext'dan tashqarida — til to'g'ridan-to'g'ri saqlangan tanlovdan
        let lang: Lang = "uz";
        try { lang = (localStorage.getItem("lang") as Lang) || "uz"; } catch { /* yo'q */ }
        const t = getT(lang);
        const err = this.state.error;
        return (
          <div className="flex flex-col items-center justify-center min-h-screen bg-app text-white px-6 py-10 text-center">
            <div className="w-16 h-16 rounded-3xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mb-6">
              <AlertTriangle className="w-8 h-8 text-rose-400" />
            </div>
            <h1 className="text-2xl font-bold mb-3">{t("crash_title")}</h1>
            <p className="text-slate-400 mb-8 max-w-sm leading-relaxed">{t("crash_body")}</p>

            <div className="w-full max-w-xs flex flex-col gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="h-12 rounded-2xl bg-primary text-black font-bold active:scale-95 transition-transform"
              >
                {t("crash_reload")}
              </button>
              <button
                type="button"
                onClick={async () => {
                  // Buzilgan kesh sabab bo'lsa — tozalab qayta yuklash (kirish saqlanadi)
                  try { await clearQueryCache(); } catch { /* yo'q */ }
                  window.location.reload();
                }}
                className="h-12 rounded-2xl bg-white/5 border border-white/10 text-slate-200 font-semibold active:scale-95 transition-transform"
              >
                {t("crash_reset")}
              </button>
            </div>

            {/* Texnik tafsilot yashirin: test qiluvchi skrinshot yubora oladi */}
            {err && (
              <details className="w-full max-w-md mt-8 text-left">
                <summary className="text-xs text-slate-500 text-center cursor-pointer select-none">{t("crash_details")}</summary>
                <p className="mt-3 text-red-400 text-[10px] font-mono p-4 bg-black/40 rounded-xl overflow-auto max-h-64 whitespace-pre-wrap border border-red-500/20 select-text">
                  {err.toString()}
                  {import.meta.env.DEV && err.stack ? `\n\n${err.stack}` : ""}
                </p>
              </details>
            )}
          </div>
        );
      }
      return this.props.children;
    }
  }

  import { UserProvider } from "./store/UserContext.tsx";

  // Yagona kesh: React Query + localStorage (7 kun). Persister bo'lmasa
  // (storage yopiq) — oddiy provayder.
  function QueryProvider({ children }: { children: ReactNode }) {
    if (!queryPersister) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    }
    return (
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister: queryPersister,
          maxAge: CACHE_MAX_AGE,
          buster: CACHE_BUSTER,
          dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
        }}
      >
        {children}
      </PersistQueryClientProvider>
    );
  }

  // Taklif havolasi (?ref=KOD): router ishga tushishidan oldin saqlab olamiz
  capturePendingReferral();
  // Odatlar to'plami havolasi (?pack=KOD) — kirgach qabul qilish oynasi ochiladi
  capturePendingPack();

  createRoot(document.getElementById("root")!).render(
    <ErrorBoundary>
      <QueryProvider>
        <UserProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
        </UserProvider>
      </QueryProvider>
    </ErrorBoundary>
  );

  if ("serviceWorker" in navigator && Capacitor.isNativePlatform()) {
    // Ilovada fayllar qurilmaning o'zidan keladi — service worker kerak emas
    // (eski o'rnatilganlari olib tashlanadi)
    navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  } else if ("serviceWorker" in navigator) {
    // Birinchi o'rnatishda (controller yo'q) clients.claim() ham controllerchange
    // beradi — u holda qayta yuklanmaydi (OAuth qaytishi uzilmasin)
    const hadController = !!navigator.serviceWorker.controller;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
    // A tab that was already open keeps running its old in-memory JS bundle
    // even after a new service worker activates in the background — reload
    // once so an already-open tab always picks up the deployed fix instead
    // of silently running stale code indefinitely.
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing || !hadController) return;
      refreshing = true;
      window.location.reload();
    });
  }
