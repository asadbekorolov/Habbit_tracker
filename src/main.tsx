
  import { createRoot } from "react-dom/client";
  import { QueryClientProvider } from "@tanstack/react-query";
  import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
  import { queryClient, queryPersister, CACHE_MAX_AGE, CACHE_BUSTER, shouldPersistQuery } from "./services/queryClient";
  import { BrowserRouter } from "react-router-dom";
  import React, { Component, ErrorInfo, ReactNode } from "react";
  import App from "./App.tsx";
  import "./styles/index.css";
  import { Capacitor } from "@capacitor/core";
  import { capturePendingReferral } from "./utils/referral";
  import { capturePendingPack } from "./utils/habitPack";
  import { themeService } from "./services/themeService";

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
        return (
          <div className="flex flex-col items-center justify-center min-h-screen bg-app text-white p-6 text-center">
            <h1 className="text-2xl font-bold mb-4">Nimadir xato ketdi</h1>
            <p className="text-gray-400 mb-6">Ilovani yuklashda xatolik yuz berdi. Iltimos, keshni tozalab qaytadan urinib ko'ring.</p>

            <div className="w-full max-w-md text-left mb-6">
              <p className="text-red-400 text-[10px] font-mono p-4 bg-black/40 rounded-xl overflow-auto max-h-64 whitespace-pre-wrap border border-red-500/20">
                {this.state.error?.toString()}
                {"\n\n"}
                {this.state.error?.stack}
              </p>
            </div>

            <button
              onClick={() => window.location.reload()}
              className="px-6 py-3 bg-[#4ADE80] text-black font-bold rounded-xl active:scale-95 transition-transform"
            >
              Qayta yuklash
            </button>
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

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
    // A tab that was already open keeps running its old in-memory JS bundle
    // even after a new service worker activates in the background — reload
    // once so an already-open tab always picks up the deployed fix instead
    // of silently running stale code indefinitely.
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }
