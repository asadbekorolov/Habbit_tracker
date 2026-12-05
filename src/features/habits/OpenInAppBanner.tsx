// Veb-saytda (Android brauzerida) to'plam havolasi ochilganda tepada chiqadigan
// "IDROK ilovasida ochish" banneri. intent:// havola ilovani ochadi; ilova
// o'rnatilmagan bo'lsa Chrome Play Market sahifasini ochadi.
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Smartphone, X, ArrowRight } from "lucide-react";
import { useLang } from "../../store/LangContext";
import { getPendingPack, PENDING_PACK_EVENT } from "../../utils/habitPack";
import { getPendingReferral } from "../../utils/referral";
import { appIntentUrl, isAndroidBrowser } from "../../utils/incomingLink";

export function OpenInAppBanner() {
  const { t } = useLang();
  const eligible = !Capacitor.isNativePlatform() && typeof navigator !== "undefined" && isAndroidBrowser(navigator.userAgent);
  const [code, setCode] = useState<string | null>(() => (eligible ? getPendingPack() : null));
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!eligible) return;
    const onChange = () => setCode(getPendingPack());
    window.addEventListener(PENDING_PACK_EVENT, onChange);
    return () => window.removeEventListener(PENDING_PACK_EVENT, onChange);
  }, [eligible]);

  if (!eligible || !code || dismissed) return null;

  return (
    <div
      role="region"
      aria-label={t("open_in_app_title")}
      className="fixed inset-x-0 top-0 z-[10001] px-3"
      style={{ paddingTop: "calc(env(safe-area-inset-top) + 8px)" }}
    >
      <div
        className="mx-auto max-w-md flex items-center gap-3 rounded-2xl px-3.5 py-3 border border-emerald-500/30 shadow-2xl"
        style={{ background: "var(--app-bg)" }}
      >
        <div className="w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center bg-emerald-500/10 border border-emerald-500/25">
          <Smartphone size={18} className="text-emerald-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold text-white leading-tight">{t("open_in_app_title")}</div>
          <div className="text-[11px] text-slate-400 leading-snug mt-0.5">{t("open_in_app_hint")}</div>
        </div>
        <a
          href={appIntentUrl(code, getPendingReferral())}
          className="shrink-0 min-h-10 flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold bg-emerald-500 text-slate-950 active:scale-95"
          style={{ textDecoration: "none" }}
        >
          {t("open_in_app_btn")} <ArrowRight size={14} />
        </a>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={t("ref_close")}
          className="shrink-0 w-10 h-10 flex items-center justify-center rounded-xl bg-white/[0.06] text-slate-400"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
