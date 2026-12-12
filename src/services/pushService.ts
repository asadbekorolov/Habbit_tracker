// Android push (G13, FCM). Faqat APK google-services.json bilan yig'ilganda
// ishlaydi (__FCM_ENABLED__ — vite.config.ts build paytida tekshiradi):
// Firebase sozlanmagan bo'lsa register() ilovani yiqitadi, shuning uchun
// bayroqsiz umuman chaqirilmaydi.
import { Capacitor } from "@capacitor/core";
import { registerPushDevice, unregisterPushDevice } from "./db";
import { st } from "../utils/serviceT";

let started = false;
let token: string | null = null;
let lang = "uz";
let openLink: ((link: string) => void) | null = null;

export function pushAvailable(): boolean {
  return __FCM_ENABLED__ && Capacitor.getPlatform() === "android";
}

/** Kirgandan keyin va til o'zgarganda chaqiriladi (token tili yangilanadi) */
export async function initPush(opts: { lang: string; onOpen: (link: string) => void }) {
  lang = opts.lang;
  openLink = opts.onOpen;
  if (!pushAvailable()) return;
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    if (!started) {
      started = true;
      await PushNotifications.addListener("registration", (t) => {
        token = t.value;
        registerPushDevice(t.value, lang).catch(() => { /* 075 hali yo'q — keyingi safar */ });
      });
      await PushNotifications.addListener("registrationError", (e) => console.warn("push registration failed", e));
      // Bildirishnoma bosildi — guruhga o'tamiz (ilova yopiq bo'lsa ham hodisa saqlanadi)
      await PushNotifications.addListener("pushNotificationActionPerformed", (a) => {
        const link = String(a.notification?.data?.link || "");
        if (link && !link.includes(":")) openLink?.(link);
      });
      await PushNotifications.createChannel({
        id: "groups", name: st("push_channel_groups"), description: st("push_channel_groups_desc"),
        importance: 4, visibility: 1, vibration: true,
      }).catch(() => {});
    }
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await PushNotifications.requestPermissions();
    if (perm.receive !== "granted") return;
    await PushNotifications.register();
  } catch (e) {
    console.warn("push init failed", e);
  }
}

/** Chiqishdan oldin (sessiya hali bor paytda): bu qurilmaga boshqa push kelmasin */
export async function stopPush() {
  if (!pushAvailable()) return;
  const t = token;
  token = null;
  if (t) await unregisterPushDevice(t).catch(() => {});
  // Server yozuvi o'chmagan bo'lsa ham (oflayn, sessiya tugagan) — FCM
  // tokenining o'zi bekor qilinadi: eski foydalanuvchi pushlari bu
  // qurilmaga kelmaydi. Keyingi kirishda initPush yangi token oladi.
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    await PushNotifications.unregister();
  } catch { /* plagin yo'q */ }
}
