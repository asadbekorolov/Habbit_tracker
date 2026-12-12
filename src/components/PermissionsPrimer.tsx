// Birinchi ishga tushganda (bir marta): eslatmalar hamda uyqu va ekran
// vaqtini avtomatik o'qish uchun ruxsat. Avval nima uchun kerakligi aytiladi,
// keyin tizim oynalari: bildirishnomalar (Android 13+), Health Connect (uyqu,
// qadamlar) va "Foydalanish ma'lumotlari" sozlamasi (ekran vaqti — Android
// uni faqat sozlamalar orqali beradi).
// Ruxsat berilmasa ham bo'ladi: Kundalikdagi plitka bosilsa qayta so'raladi.
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Bell, Moon, Smartphone, Loader2 } from "lucide-react";
import { useLang } from "../store/LangContext";
import { Sheet, sheetBtn } from "./Sheet";
import { healthSyncService } from "../services/healthSyncService";
import { isScreenTimeGranted, requestScreenTimePermission } from "../services/autoMetricsService";
import { notificationService } from "../services/notificationService";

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
      const [screen, hcAvailable, notif] = await Promise.all([
        isScreenTimeGranted(), healthSyncService.isAvailable(), notificationService.permission(),
      ]);
      const health = hcAvailable ? await healthSyncService.checkPermissions() : true;
      if (!alive) return;
      if (screen && health && notif === "granted") { finish(); return; }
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
      // Avval eslatmalar: bitta tizim oynasi, ilovadan chiqarmaydi
      await notificationService.initNotifications();
      if (await healthSyncService.isAvailable()) {
        if (!(await healthSyncService.checkPermissions())) await healthSyncService.requestPermissions();
      }
      if (!(await isScreenTimeGranted())) await requestScreenTimePermission();
    } finally {
      setBusy(false);
      finish();
    }
  }

  return (
    <Sheet
      open={open}
      onClose={finish}
      title={t("perm_title")}
      description={t("perm_sub")}
      dismissible={!busy}
      hideClose
      footer={
        <div className="space-y-2">
          <button type="button" onClick={allow} disabled={busy} className={sheetBtn.primary}>
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : t("perm_allow")}
          </button>
          <button
            type="button"
            onClick={finish}
            data-modal-close-trigger
            className="w-full h-11 rounded-2xl text-slate-400 font-semibold text-sm"
          >
            {t("perm_later")}
          </button>
        </div>
      }
    >
      <div className="space-y-2.5">
        <Row icon={<Bell className="w-5 h-5" />} tone="bg-emerald-500/15 text-emerald-300" title={t("perm_notif")} sub={t("perm_notif_sub")} />
        <Row icon={<Moon className="w-5 h-5" />} tone="bg-indigo-500/15 text-indigo-300" title={t("auto_sleep")} sub={t("perm_sleep_sub")} />
        <Row icon={<Smartphone className="w-5 h-5" />} tone="bg-rose-500/15 text-rose-300" title={t("auto_screen")} sub={t("perm_screen_sub")} />
      </div>
    </Sheet>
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
