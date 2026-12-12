// db/auth.ts — Kirish, ro'yxatdan o'tish, Google, sessiya.
// Eski importlar uchun hammasi src/services/db.ts orqali qayta eksport qilinadi.

import { Capacitor } from '@capacitor/core'
import { supabase } from '../supabase'
import type { Profile } from '../supabase'
import { AVATAR_COLORS, PUBLIC_PROFILE_COLUMNS, getMyProfile, getMyProfileOrThrow } from './core'
import { st } from '../../utils/serviceT'

// ─── AUTH ──────────────────────────────────────────────────
export async function signInUser(email: string, password: string): Promise<Profile> {
  const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
  if (authError) throw authError

  const data = await getMyProfileOrThrow()

  if (data.is_banned) {
    await supabase.auth.signOut();
    throw new Error(st('svc_account_banned'));
  }

  return data
}

export async function resetUserPassword(email: string) {
  // Android'da WebView manzili https://localhost — protokol bo'yicha aniqlash
  // ishlamasdi (havola ilovaga emas, saytga ochilardi)
  const redirectToUrl = Capacitor.isNativePlatform()
    ? 'com.idrok.app://reset-password'
    : `${window.location.origin}/reset-password`;

  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: redirectToUrl,
  });
  if (error) throw error;
}

export async function resendConfirmationEmail(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  if (error) throw error;
}

// Ro'yxatdan o'tish endi to'g'ridan-to'g'ri emailga 6 xonali kod
// yuborishdan boshlanadi (avvalgi telefon-SMS OTP oqimi bilan bir xil
// shakl) — parol faqat kod tasdiqlangandan keyin o'rnatiladi, shuning
// uchun tasdiqlanmagan email bilan hech qachon ishlaydigan akkaunt
// yaratilmaydi.
export async function sendEmailOtp(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) throw error;
}

export async function verifyEmailOtpAndCreateAccount(
  email: string,
  token: string,
  password: string,
  displayName: string,
  username: string
): Promise<Profile> {
  const { data: existingUsername } = await supabase
    .from('profiles')
    .select('username')
    .eq('username', username)
    .maybeSingle();
  if (existingUsername) throw new Error(st('svc_username_taken'));

  const { error: otpError } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (otpError) throw otpError;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error(st('svc_user_not_found'));

  // Agar bu email allaqachon ro'yxatdan o'tgan bo'lsa, signInWithOtp uni
  // shunchaki tizimga kiritadi (login sifatida) — profil borligini
  // tekshirmasak, "ro'yxatdan o'tish" oqimi uning mavjud parolini
  // qayta yozib yuborishi mumkin edi.
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();
  if (existingProfile) {
    await supabase.auth.signOut();
    throw new Error(st('svc_email_registered'));
  }

  // registration_completed: aks holda "ali_7" kabi nomlar avtomatik deb
  // hisoblanib, foydalanuvchi har kirishda chiqarib yuborilardi
  const { error: updateError } = await supabase.auth.updateUser({ password, data: { registration_completed: true } });
  if (updateError) throw updateError;

  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, username, display_name: displayName, avatar_color: color });
  if (error) throw error;
  return getMyProfileOrThrow();
}

/** Ombordagi o'z fayllarimni o'chirish (hisob o'chirilishidan oldin).
 *  Bazadagi yozuvlar kaskad bilan o'chadi, fayllar esa yo'q — shuning uchun
 *  avatar va guruh isbotlari (rasm, ovoz) shu yerda tozalanadi. Xato — jim. */
async function removeFolder(bucket: string, folder: string) {
  for (let round = 0; round < 20; round++) {
    const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 1000 })
    if (error || !data || data.length === 0) return
    const paths = data.filter((f: any) => f.id).map((f: any) => `${folder}/${f.name}`)
    if (paths.length === 0) return
    const { error: rmError } = await supabase.storage.from(bucket).remove(paths)
    if (rmError) return
  }
}

async function removeMyStorageFiles() {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const tasks: Promise<void>[] = [removeFolder('avatars', user.id)]
  const { data: groups } = await supabase.from('group_members').select('group_id').eq('user_id', user.id)
  for (const g of groups || []) tasks.push(removeFolder('group-proofs', `${g.group_id}/${user.id}`))
  await Promise.allSettled(tasks)
}

export async function deleteOwnAccount() {
  try { await removeMyStorageFiles() } catch { /* fayllar — ixtiyoriy */ }
  const { error } = await supabase.rpc('delete_own_account');
  if (error) throw error;
  await supabase.auth.signOut();
}

export async function updateUserPassword(newPassword: string) {
  const { data, error } = await supabase.auth.updateUser({
    password: newPassword
  });
  if (error) throw error;
  return data;
}

export async function signOutUser() {
  try {
    await supabase.auth.signOut();
  } catch (e) {
    console.warn("signOutUser error:", e);
  }
}

export async function getProfileById(userId: string): Promise<Profile> {
  // O'z profili — to'liq (shaxsiy ustunlar bilan); boshqalarniki — faqat ochiq ustunlar.
  const { data: { session } } = await supabase.auth.getSession()
  let data: Profile
  if (session?.user?.id === userId) {
    data = await getMyProfileOrThrow()
  } else {
    const res = await supabase
      .from('profiles')
      .select(PUBLIC_PROFILE_COLUMNS)
      .eq('id', userId)
      .single()
    if (res.error) throw res.error
    data = res.data as unknown as Profile
  }

  // Merge local cached biometrics if database columns are awaiting schema cache refresh
  try {
    const rawLocal = localStorage.getItem(`user_biometrics_${userId}`);
    if (rawLocal) {
      const localBio = JSON.parse(rawLocal);
      return {
        ...data,
        birth_date: data.birth_date || localBio.birth_date || null,
        height_cm: data.height_cm || localBio.height_cm || null,
        weight_kg: data.weight_kg || localBio.weight_kg || null,
      };
    }
  } catch {}

  return data
}

export async function updateBiometrics(
  userId: string,
  heightCm: number,
  weightKg: number,
  birthDateStr: string,
  gender?: 'male' | 'female' | null
): Promise<Profile> {
  const numHeight = Number(heightCm);
  const numWeight = Number(weightKg);

  // 1. Format date strictly as YYYY-MM-DD
  let formattedDate = birthDateStr;
  let birthYear = 2000;
  try {
    const d = new Date(birthDateStr);
    if (!isNaN(d.getTime())) {
      const year = d.getFullYear();
      birthYear = year;
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      formattedDate = `${year}-${month}-${day}`;
    }
  } catch {}

  // Save to local storage cache so local UI profile state retains biometrics immediately
  try {
    localStorage.setItem(`user_biometrics_${userId}`, JSON.stringify({
      height_cm: numHeight,
      weight_kg: numWeight,
      birth_date: formattedDate,
      birth_year: birthYear,
    }));
  } catch (e) {
    console.warn("LocalStorage biometrics caching warning:", e);
  }

  // 2. Update (047 migratsiyasi birth_date/birth_year/height_cm/weight_kg
  //    ustunlari mavjudligini kafolatlaydi). Natija get_my_profile() orqali
  //    o'qiladi — profiles'dan select('*') endi ruxsat etilmaydi.
  try {
    const payload: Record<string, any> = {
      birth_date: formattedDate,
      height_cm: numHeight,
      weight_kg: numWeight,
    };
    if (!isNaN(birthYear) && birthYear > 1900) {
      payload.birth_year = birthYear;
    }

    const { error } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', userId);

    // Jins (060) alohida yoziladi: ustun hali bo'lmasa ham bo'y/vazn saqlanadi
    if (!error && (gender === 'male' || gender === 'female')) {
      const { error: gErr } = await supabase.from('profiles').update({ gender }).eq('id', userId);
      if (gErr) console.warn("Gender update skipped:", gErr.message);
    }

    if (error) {
      console.error("Supabase Biometrics Update Error:", error);
    } else {
      const fresh = await getMyProfile();
      if (fresh) {
        return {
          ...fresh,
          birth_date: formattedDate,
          height_cm: numHeight,
          weight_kg: numWeight,
        };
      }
    }

    // Return locally cached metrics if DB schema rejected column
    return {
      id: userId,
      birth_date: formattedDate,
      height_cm: numHeight,
      weight_kg: numWeight,
    } as any;

  } catch (err: any) {
    console.error("Uncaught Biometrics Update Exception:", err);

    // Return locally augmented profile so user is NEVER blocked from onboarding
    return {
      id: userId,
      birth_date: formattedDate,
      height_cm: numHeight,
      weight_kg: numWeight,
    } as any;
  }
}

export async function ensureProfileForUser(user: any): Promise<Profile> {
  const existingProfile = await getMyProfile().catch(() => null);

  if (existingProfile) {
    if (existingProfile.is_banned) {
      await supabase.auth.signOut();
      throw new Error(st('svc_account_banned'));
    }
    return existingProfile;
  }

  const meta = user.user_metadata || {};
  const email = user.email || '';
  const rawName = meta.full_name || meta.name || email.split('@')[0] || 'User';
  const cleanUsername = (email.split('@')[0] || 'user').toLowerCase().replace(/[^a-z0-9_]/g, '') + '_' + Math.floor(Math.random() * 1000);
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

  const { error } = await supabase
    .from('profiles')
    .upsert({
      id: user.id,
      display_name: rawName,
      full_name: rawName,
      username: cleanUsername,
      avatar_url: meta.avatar_url || meta.picture || null,
      avatar_color: color,
    });

  if (error) throw error;
  return getMyProfileOrThrow();
}

export async function createProfileForGoogleUser(
  user: any,
  displayName: string,
  username: string
): Promise<Profile> {
  const { data: existingUsername } = await supabase
    .from('profiles')
    .select('username')
    .eq('username', username)
    .maybeSingle();
  if (existingUsername) {
    throw new Error(st('svc_username_taken'));
  }

  const meta = user.user_metadata || {};
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

  const { error } = await supabase
    .from('profiles')
    .upsert({
      id: user.id,
      display_name: displayName,
      full_name: displayName,
      username: username,
      avatar_url: meta.avatar_url || meta.picture || null,
      avatar_color: color,
    });

  if (error) throw error;

  try {
    await supabase.auth.updateUser({ data: { registration_completed: true } });
  } catch (_) {}

  return getMyProfileOrThrow();
}

// Faqat foydalanuvchi o'zgartira oladigan ustunlar (047 GRANT UPDATE ro'yxati).
// Ramka/unvon — equipCosmetic(), yaltiroq ism — purchaseShopItem() orqali.
export async function updateUserProfile(
  userId: string,
  updates: {
    display_name?: string; full_name?: string; username?: string; avatar_url?: string | null;
    bio?: string | null; telegram_username?: string | null;
    instagram_username?: string | null; telegram_private?: boolean;
    profile_private?: boolean; avatar_color?: string;
    height_cm?: number | null;
    weight_kg?: number | null;
    birth_date?: string | null;
  }
): Promise<Profile> {
  const { error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
  if (error) throw error
  return getMyProfileOrThrow()
}

// Ramka, yaltiroq ism yoki unvonni taqish/yechish — egalik va muddat serverda
// tekshiriladi. Yechish muddatni kuydirmaydi.
export async function equipCosmetic(kind: 'frame' | 'glow' | 'title', itemId: string | null): Promise<Profile> {
  const { error } = await supabase.rpc('equip_cosmetic', { p_kind: kind, p_item_id: itemId })
  if (error) throw new Error(error.message.includes('not_owned') ? st('svc_not_owned') : error.message)
  return getMyProfileOrThrow()
}

/** Eski avatar fayli (faqat o'z papkasidagi) — xato jim */
export async function removeOwnAvatarFile(userId: string, url: string): Promise<void> {
  const marker = `/storage/v1/object/public/avatars/`
  const i = url.indexOf(marker)
  if (i < 0) return
  const path = decodeURIComponent(url.slice(i + marker.length).split('?')[0])
  if (!path.startsWith(`${userId}/`)) return
  await supabase.storage.from('avatars').remove([path]).catch(() => {})
}

export async function uploadAvatar(userId: string, file: File): Promise<string> {
  if (file.size > 2 * 1024 * 1024) throw new Error(st('svc_avatar_too_big'))
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (!ext || !['jpg', 'jpeg', 'png', 'webp'].includes(ext))
    throw new Error(st('svc_avatar_format'))

  const fileName = `${userId}/${Date.now()}.${ext}`
  const { error: uploadError } = await supabase.storage.from('avatars').upload(fileName, file, { upsert: true })

  if (uploadError) {
    const msg = (uploadError.message || '').toLowerCase()
    if (msg.includes('bucket') || msg.includes('not found'))
      throw new Error(st('svc_avatar_bucket'))
    if (msg.includes('policy') || msg.includes('permission') || msg.includes('unauthorized') || msg.includes('403'))
      throw new Error(st('svc_avatar_policy'))
    console.warn('avatar upload', uploadError.message)
    throw new Error(st('svc_avatar_upload_error'))
  }

  const { data } = supabase.storage.from('avatars').getPublicUrl(fileName)
  return data.publicUrl
}
