// Ro'yxatdan o'tish tugaganmi — UserContext, LoginPage va Google kirishi
// uchun yagona qoida.
//
// Eski qoida foydalanuvchi nomi "_<raqam>" bilan tugasa (masalan "ali_7")
// uni tugallanmagan deb hisoblardi — email bilan shunday nom tanlaganlar
// har kirishda chiqarib yuborilardi. Endi bu shakl faqat Google akkaunti
// uchun (eski avtomatik profillar) va faqat belgi qo'yilmagan bo'lsa.

type AuthUserLike = {
  user_metadata?: Record<string, unknown> | null;
  app_metadata?: Record<string, unknown> | null;
} | null | undefined;

const AUTO_USERNAME = /_\d{1,4}$/;

function isGoogleOnly(user: AuthUserLike): boolean {
  const app = user?.app_metadata || {};
  const providers = Array.isArray(app.providers) ? (app.providers as unknown[]) : [app.provider];
  return providers.length > 0 && providers.every((p) => p === 'google');
}

/** Profil bor va ro'yxatdan o'tish tugagan bo'lsa — true. */
export function isRegistrationComplete(user: AuthUserLike, profile: { username?: string | null } | null | undefined): boolean {
  if (!profile) return false;
  const flag = user?.user_metadata?.registration_completed;
  if (flag === true) return true;
  if (flag === false) return false;
  // Belgi yo'q (eski akkauntlar): faqat Google + avtomatik nom — tugallanmagan
  return !(isGoogleOnly(user) && AUTO_USERNAME.test(profile.username || ''));
}
