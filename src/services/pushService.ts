// Android push (G13, FCM). Faqat APK google-services.json bilan yig'ilganda
// ishlaydi (__FCM_ENABLED__ — vite.config.ts build paytida tekshiradi):
// Firebase sozlanmagan bo'lsa register() ilovani yiqitadi, shuning uchun
// bayroqsiz umuman chaqirilmaydi.
import { Capacitor } from "@capacitor/core";
import { registerPushDevice, unregisterPushDevice } from "./db";
import { notifT } from "./notificationService";

/** Bu qurilmaning joriy FCM tokeni (qurilmaga tegishli, hisobga emas) */
const TOKEN_KEY = "push_token";
/** Serverdan o'chirilishi kerak bo'lgan token (chiqishda tarmoq bo'lmagan) */
const PENDING_KEY = "push_unreg_pending";

let started = false;
let token: string | null = null;
let lang = "uz";
let openLink: ((link: string) => void) | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* yo'q */ }
};

export function pushAvailable(): boolean {
  return __FCM_ENABLED__ && Capacitor.getPlatform() === "android";
}

/**
 * Oflayn (yoki sessiyasiz) chiqishda server yozuvi o'chmay qolgan bo'lsa —
 * shu yerda o'chiriladi. 089 dan boshlab sessiya kerak emas: tokenni bilish
 * yetarli. Ilova ochilganda va kirishdan oldin chaqiriladi.
 */
export async function flushPendingPushUnregister(): Promise<void> {
  const pending = read(PENDING_KEY);
  if (!pending) return;
  try {
    await unregisterPushDevice(pending);
    write(PENDING_KEY, null);
  } catch { /* hali ham tarmoq yo'q — keyingi safar */ }
}

function saveToken(value: string, attempt = 0) {
  registerPushDevice(value, lang).catch(() => {
    // Tarmoq uzilgan yoki 075 hali yo'q — bir marta qayta urinamiz
    if (attempt >= 1 || token !== value) return;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { if (token === value) saveToken(value, attempt + 1); }, 30_000);
  });
}

/** Kirgandan keyin, til o'zgarganda va ruxsat berilganda chaqiriladi (token tili yangilanadi) */
export async function initPush(opts: { lang: string; onOpen: (link: string) => void }) {
  lang = opts.lang;
  openLink = opts.onOpen;
  if (!pushAvailable()) return;
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    if (!started) {
      await PushNotifications.addListener("registration", (t) => {
        token = t.value;
        write(TOKEN_KEY, t.value);
        // Shu tokenni endi yangi hisob ishlatadi — "o'chirish kerak" belgisi bekor
        if (read(PENDING_KEY) === t.value) write(PENDING_KEY, null);
        saveToken(t.value);
      });
      await PushNotifications.addListener("registrationError", (e) => console.warn("push registration failed", e));
      // Bildirishnoma bosildi — guruhga o'tamiz (ilova yopiq bo'lsa ham hodisa saqlanadi)
      await PushNotifications.addListener("pushNotificationActionPerformed", (a) => {
        const link = String(a.notification?.data?.link || "");
        if (link && !link.includes(":") && !link.includes("//")) openLink?.(link);
      });
      // Tinglovchilar ulangandan keyin: xato bo'lsa keyingi chaqiruvda qayta uriniladi
      started = true;
    }
    // Kanal nomi telefon sozlamalarida ko'rinadi — joriy tilda (til almashsa yangilanadi)
    const t = await notifT();
    await PushNotifications.createChannel({
      id: "groups", name: t("push_channel_groups"), description: t("push_channel_groups_desc"),
      importance: 4, visibility: 1, vibration: true,
    }).catch(() => {});
    // Ruxsat bu yerda SO'RALMAYDI (PermissionsPrimer / Sozlamalar so'raydi) —
    // berilgach NOTIF_PERMISSION_EVENT orqali qayta chaqirilamiz
    const perm = await PushNotifications.checkPermissions();
    if (perm.receive !== "granted") return;
    // Oldingi foydalanuvchidan qolgan yozuv avval o'chadi, keyin token shu hisobga yoziladi
    await flushPendingPushUnregister();
    await PushNotifications.register();
  } catch (e) {
    console.warn("push init failed", e);
  }
}

/**
 * Chiqishda: bu qurilmaga oldingi foydalanuvchi pushlari kelmasin.
 * Token xotirada bo'lmasa ham (ilova qayta ochilgan, ruxsat olib qo'yilgan)
 * saqlangan nusxadan olinadi. Server yozuvi o'chmasa (oflayn) — belgilab
 * qo'yiladi va keyingi ochilishda o'chiriladi.
 */
export async function stopPush() {
  if (!pushAvailable()) return;
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  const t = token || read(TOKEN_KEY);
  token = null;
  write(TOKEN_KEY, null);
  if (t) {
    try { await unregisterPushDevice(t); }
    catch { write(PENDING_KEY, t); }
  }
  // FCM tokenining o'zini ham bekor qilishga urinamiz (tarmoq kerak — kafolat emas)
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    await PushNotifications.unregister();
  } catch { /* plagin yo'q */ }
}
