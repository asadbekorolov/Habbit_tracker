// Birinchi ishga tushganda (bir marta): uyqu va ekran vaqtini avtomatik o'qish
// uchun ruxsat. Avval nima uchun kerakligi aytiladi, keyin tizim oynalari:
// Health Connect (uyqu, qadamlar) va "Foydalanish ma'lumotlari" sozlamasi
// (ekran vaqti — Android uni faqat sozlamalar orqali beradi).
// Ruxsat berilmasa ham bo'ladi: Kundalikdagi plitka bosilsa qayta so'raladi.
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Moon, Smartphone, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { useLang } from "../store/LangContext";
import { healthSyncService } from "../services/healthSyncService";
import { isScreenTimeGranted, requestScreenTimePermission } from "../services/autoMetricsService";

const DONE_KEY = "perm_primer_done_v1";

export function PermissionsPrimer({ enabled }: { enabled: boolean }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    if (!(Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android")) return;
    try { if (localStorage.getItem(DONE_KEY)) return; } catch { return; }
    let alive = true;
    (async () => {
      // Hammasi allaqachon berilgan bo'lsa — so'ramaymiz
      const [screen, hcAvailable] = await Promise.all([isScreenTimeGranted(), healthSyncService.isAvailable()]);
      const health = hcAvailable ? await healthSyncService.checkPermissions() : true;
      if (!alive) return;
      if (screen && health) { finish(); return; }
      setOpen(true);
    })().catch(() => {});
    return () => { alive = false; };
  }, [enabled]);

  function finish() {
    try { localStorage.setItem(DONE_KEY, "1"); } catch { /* yo'q */ }
    setOpen(false);
  }

  async function allow() {
    setBusy(true);
    try {
      if (await healthSyncService.isAvailable()) {
        if (!(await healthSyncService.checkPermissions())) await healthSyncService.requestPermissions();
      }
      if (!(await isScreenTimeGranted())) await requestScreenTimePermission();
    } finally {
      setBusy(false);
      finish();
    }
  }

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="perm-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm">
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        transition={{ type: "spring", damping: 26, stiffness: 220 }}
        className="w-full max-w-md rounded-t-[2rem] bg-slate-900 border-t border-white/10 p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
      >
        <h2 id="perm-title" className="text-lg font-bold text-white">{t("perm_title")}</h2>
        <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">{t("perm_sub")}</p>

        <div className="mt-5 space-y-2.5">
          <Row icon={<Moon className="w-5 h-5" />} tone="bg-indigo-500/15 text-indigo-300" title={t("auto_sleep")} sub={t("perm_sleep_sub")} />
          <Row icon={<Smartphone className="w-5 h-5" />} tone="bg-rose-500/15 text-rose-300" title={t("auto_screen")} sub={t("perm_screen_sub")} />
        </div>

        <button
          type="button"
          onClick={allow}
          disabled={busy}
          className="mt-6 w-full h-12 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-70"
        >
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : t("perm_allow")}
        </button>
        <button
          type="button"
          onClick={finish}
          data-modal-close-trigger
          className="mt-2 w-full h-11 rounded-2xl text-slate-400 font-semibold text-sm"
        >
          {t("perm_later")}
        </button>
      </motion.div>
    </div>
  );
}

function Row({ icon, tone, title, sub }: { icon: React.ReactNode; tone: string; title: string; sub: string }) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
      <span className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${tone}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-100">{title}</span>
        <span className="block text-xs text-slate-400 leading-snug">{sub}</span>
      </span>
    </div>
  );
}
