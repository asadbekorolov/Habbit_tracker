// db/habits.ts — Odatlar, loglar, belgilash (toggle_habit_atomic), muzlatish, kunlik vazifalar, rutinalar.
// Eski importlar uchun hammasi src/services/db.ts orqali qayta eksport qilinadi.

import { supabase } from '../supabase'
import type { Routine, RoutineItem } from '../supabase'
import { normalizeApostrophes } from '../../utils/text'
import { st } from '../../utils/serviceT'
import { tashkentTodayAnchor, toDateStr, isTashkentDateOpen } from '../../utils/date'
import { fetchAllPages } from '../../utils/pagination'
import { COMPACT_LOG_COLUMNS, isHabitLogSuccess, type CompactLog } from './core'

// ─── HABITS ────────────────────────────────────────────────
export async function getHabits(userId: string) {
  const { data, error } = await supabase
    .from('habits')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data || []
}

/** Barcha odatlar (o'chirilganlari ham) — eski loglarga nom/tur berish uchun. */
export type HabitMeta = { id: string; name: string; emoji: string | null; type: 'positive' | 'negative'; is_active: boolean; days_of_week?: number[] | null; created_at?: string | null }
export async function getHabitsMeta(userId: string): Promise<HabitMeta[]> {
  const { data, error } = await supabase
    .from('habits')
    .select('id, name, emoji, type, is_active, days_of_week, created_at')
    .eq('user_id', userId)
  if (error) throw error
  return (data || []) as HabitMeta[]
}

export async function addHabit(
  userId: string,
  name: string,
  emoji: string,
  type: 'positive' | 'negative',
  target_value: number = 1,
  unit: string = '',
  scheduledStart?: string,
  scheduledEnd?: string,
  description: string = '',
  daysOfWeek?: number[]
) {
  const baseData: Record<string, unknown> = { user_id: userId, name: normalizeApostrophes(name), emoji, type };
  if (target_value > 1 || unit) {
    baseData.target_value = target_value;
    baseData.unit = unit;
  }
  if (scheduledStart) baseData.scheduled_start = scheduledStart;
  if (scheduledEnd) baseData.scheduled_end = scheduledEnd;
  if (description) baseData.description = description;
  // 052: faqat "har kuni" bo'lmasa yuboriladi (eski bazada ham ishlayveradi)
  if (daysOfWeek && daysOfWeek.length > 0 && daysOfWeek.length < 7) baseData.days_of_week = daysOfWeek;

  const { data, error } = await supabase
    .from('habits')
    .insert(baseData)
    .select()
    .single()
  if (error) throw habitWriteError(error)
  return data
}

// 082: faol odatlar soni serverda cheklangan (50)
function habitWriteError(error: { message?: string }) {
  if ((error?.message || '').includes('habit_limit')) return new Error(st('habit_limit_reached'))
  return error
}

export async function updateHabit(
  habitId: string,
  updates: { name?: string; emoji?: string; description?: string; target_value?: number; unit?: string; scheduled_start?: string | null; scheduled_end?: string | null; days_of_week?: number[] }
) {
  const { data, error } = await supabase
    .from('habits')
    .update(updates.name !== undefined ? { ...updates, name: normalizeApostrophes(updates.name) } : updates)
    .eq('id', habitId)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteHabit(habitId: string) {
  const { error } = await supabase
    .from('habits')
    .update({ is_active: false })
    .eq('id', habitId)
  if (error) throw error
}

/** O'chirishni bekor qilish ("Qaytarish"): odat va butun tarixi joyida qolgan */
export async function restoreHabit(habitId: string) {
  const { error } = await supabase
    .from('habits')
    .update({ is_active: true })
    .eq('id', habitId)
  if (error) throw habitWriteError(error)
}

// ─── HABIT LOGS ────────────────────────────────────────────
export async function getTodayLogs(userId: string) {
  return getLogsForDate(userId, toDateStr())
}

export async function getLogsForDate(userId: string, date: string) {
  const { data, error } = await supabase
    .from('habit_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('log_date', date)
  if (error) throw error
  return data
}

// ─── ODAT BELGILASH (047: yagona yo'l — toggle_habit_atomic RPC) ─────
// habit_logs'ga mijoz endi to'g'ridan-to'g'ri yoza olmaydi. Server bitta
// tranzaksiyada: egalik va sana qulfini tekshiradi, logni yozadi/o'chiradi,
// reward_ledger orqali mukofotni beradi yoki qaytarib oladi (qayta-qayta
// belgilash qo'shimcha tanga bermaydi) va kunlik vazifalarni qayta hisoblaydi.
export type HabitStatus = 'done' | 'fail' | 'neutral'

export interface HabitStatusResult {
  status: HabitStatus
  coins: number
  score: number
  total_xp: number
  level: number
  reconciliation?: ReconciliationResult
}

// Navbat (habitSyncQueueCore) xatoni `code` bo'yicha vaqtinchalik yoki doimiy
// deb ajratadi: date_locked/habit_not_found/banned/invalid_status — doimiy,
// network/auth — vaqtinchalik (qayta uriniladi).
export type HabitSyncErrorCode =
  | 'date_locked' | 'habit_not_found' | 'habit_archived' | 'banned' | 'invalid_status'
  | 'auth' | 'network' | 'unknown'

export class HabitSyncError extends Error {
  code: HabitSyncErrorCode
  constructor(code: HabitSyncErrorCode, message: string) {
    super(message)
    this.name = 'HabitSyncError'
    this.code = code
  }
}

function mapHabitRpcError(error: { message?: string; code?: string }, status?: number): HabitSyncError {
  const msg = error?.message || ''
  const lower = msg.toLowerCase()
  if (msg.includes('habit_archived')) return new HabitSyncError('habit_archived', st('svc_habit_archived'))
  if (msg.includes('date_locked')) return new HabitSyncError('date_locked', logLockedMessage())
  if (msg.includes('habit_not_found')) return new HabitSyncError('habit_not_found', st('svc_habit_not_found'))
  if (msg.includes('banned')) return new HabitSyncError('banned', st('svc_banned_short'))
  if (msg.includes('invalid_status')) return new HabitSyncError('invalid_status', st('svc_invalid_status'))
  if (msg.includes('not_authenticated') || error?.code === 'PGRST301' || lower.includes('jwt'))
    return new HabitSyncError('auth', st('svc_relogin'))
  // 5xx/408/429 — server vaqtincha ishlamayapti: navbat qayta urinadi
  if (lower.includes('fetch') || lower.includes('network') || lower.includes('timeout') ||
      (status !== undefined && (status >= 500 || status === 408 || status === 429)))
    return new HabitSyncError('network', st('svc_offline'))
  return new HabitSyncError('unknown', msg || st('svc_save_error'))
}

export async function setHabitStatus(
  habitId: string,
  status: HabitStatus,
  value: number = 1,
  date?: string
): Promise<HabitStatusResult> {
  const logDate = date || toDateStr()
  if (isLogDateLocked(logDate)) throw new HabitSyncError('date_locked', logLockedMessage())
  let res
  try {
    res = await supabase.rpc('toggle_habit_atomic', {
      p_habit_id: habitId,
      p_date: logDate,
      p_status: status,
      p_value: value,
    })
  } catch (e: any) {
    throw new HabitSyncError('network', e?.message || st('svc_offline'))
  }
  if (res.error) throw mapHabitRpcError(res.error, res.status)
  return res.data as HabitStatusResult
}

// Eski chaqiruvlar bilan moslik uchun saqlangan o'ram. userId, prevCompleted
// va isNegative endi ishlatilmaydi — hammasini server hal qiladi.
export async function toggleHabitLog(
  habitId: string,
  _userId: string,
  completed: boolean,
  value: number = 1,
  _prevCompleted?: boolean,
  _isNegative: boolean = false,
  date?: string
): Promise<HabitStatusResult> {
  return setHabitStatus(habitId, completed ? 'done' : 'fail', value, date)
}

// Kunlik Jurnal — qat'iy qulflash: har bir kun uchun belgilash/o'zgartirish
// oynasi shu kun 00:00'dan ertasi kuni soat 09:00'gacha ochiq (masalan
// "Uyqu" kabi kechayarimdan keyin tugaydigan odatlar uchun ham yetarli
// muhlat qoldiradi). Bu muddat o'tgach — hatto allaqachon belgilangan
// yozuv bo'lsa ham — kun butunlay qulflanadi: yangi belgilash, mavjud
// belgini bekor qilish yoki qiymatini o'zgartirish endi mumkin emas. Bu
// sof vaqt matematikasi (serverda cron yoki avtomatik yozuv shart emas)
// va universal — barcha odat turlariga (vaqtli/vaqtsiz/musbat/salbiy)
// bab-baravar qo'llaniladi, faqat sanaga bog'liq.
// Qoida server bilan bir xil (047: is_log_date_open) va Toshkent vaqti bo'yicha
// hisoblanadi — qurilma vaqt zonasi ta'sir qilmaydi.
/** Yopilgan kunga belgi qo'yilganda (foydalanuvchi tilida). */
export const logLockedMessage = () => st('svc_log_locked')

/** "Bajarilmadi" sababi (054: set_habit_fail_reason) — faqat ochiq kun, bajarilmagan yozuvga. */
export async function saveHabitFailReason(habitId: string, date: string, reason: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('set_habit_fail_reason', { p_habit_id: habitId, p_date: date, p_reason: reason })
  if (error) throw error
  return !!data
}

/**
 * So'nggi "bajarilmadi" sabablari (AI "Sening Aksing" uchun).
 * 054 hali qo'llanmagan bo'lsa (ustun yo'q) — bo'sh ro'yxat.
 */
export async function getRecentFailReasons(userId: string, fromDate: string): Promise<{ habit_id: string; log_date: string; fail_reason: string | null }[]> {
  const { data, error } = await supabase
    .from('habit_logs')
    .select('habit_id, log_date, fail_reason')
    .eq('user_id', userId)
    .eq('completed', false)
    .gte('log_date', fromDate)
    .not('fail_reason', 'is', null)
    .order('log_date', { ascending: false })
    .limit(60)
  if (error) return []
  return (data || []) as any
}

export function isLogDateLocked(dateStr: string, now: Date = new Date()): boolean {
  return !isTashkentDateOpen(dateStr, now)
}

// "Kutilmoqda" holatiga qaytarish (log qatorini o'chirish) — toggleHabitLog
// bilan bir xil qulflash tekshiruvidan o'tadi, shuning uchun HabitsLog.tsx
// endi bevosita supabase.from('habit_logs').delete() chaqirmaydi.
export async function deleteHabitLog(habitId: string, _userId: string, date?: string): Promise<HabitStatusResult> {
  return setHabitStatus(habitId, 'neutral', 1, date)
}

// Kunlik progress hisob-kitobi — YAGONA MANBA. App.tsx, Dashboard.tsx va HabitsLog.tsx
// bu formula orqali umumiy header foizini (completedToday/totalHabits) hisoblaydi.
// Qoida: Har ikkala odat turida ham (musbat ham, salbiy ham) completed=true muvaffaqiyatni
// (musbat odat bajarilganini yoki salbiy odat saqlanib qolinganini) anglatadi.
export function computeHabitProgress(
  habits: { id: string; type: string }[],
  logs: { habit_id: string; completed: boolean }[]
): { completed: number; total: number } {
  const completedSet = new Set<string>()
  for (const l of logs) {
    if (isHabitLogSuccess(l)) completedSet.add(l.habit_id)
  }
  let completed = 0
  let total = habits.length
  for (const h of habits) {
    if (completedSet.has(h.id)) completed++
  }
  return { completed, total }
}

export async function getMonthLogs(userId: string, year: number, month: number) {
  const from = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const to = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  const { data, error } = await supabase
    .from('habit_logs')
    .select('habit_id, log_date, completed')
    .eq('user_id', userId)
    .gte('log_date', from)
    .lte('log_date', to)
  if (error) throw error
  return data
}

/**
 * Bitta odatning bajarilgan kunlari va vaqtlari (053: completed_at) — "soat nechada"
 * tahlili uchun, so'nggi 365 ta. 053 hali qo'llanmagan bo'lsa — vaqtsiz.
 */
export async function getHabitCompletionTimes(userId: string, habitId: string): Promise<{ log_date: string; at: string | null }[]> {
  const withTime = await supabase
    .from('habit_logs')
    .select('log_date, completed_at')
    .eq('user_id', userId)
    .eq('habit_id', habitId)
    .eq('completed', true)
    .order('log_date', { ascending: false })
    .limit(365)
  if (!withTime.error) return (withTime.data || []).map((r: any) => ({ log_date: r.log_date, at: r.completed_at ?? null }))
  const { data, error } = await supabase
    .from('habit_logs')
    .select('log_date')
    .eq('user_id', userId)
    .eq('habit_id', habitId)
    .eq('completed', true)
    .order('log_date', { ascending: false })
    .limit(365)
  if (error) throw error
  return (data || []).map((r: any) => ({ log_date: r.log_date, at: null }))
}

export async function getAllTimeLogs(userId: string) {
  return fetchAllPages<any>((from, to) =>
    supabase
      .from('habit_logs')
      .select('habit_id, log_date, completed, habits(type)')
      .eq('user_id', userId)
      .eq('completed', true)
      .order('log_date', { ascending: true })
      .order('habit_id', { ascending: true })
      .range(from, to)
  )
}

/**
 * [fromDate, toDate] oralig'idagi loglar — faqat 4 ta ustun, 1000 lik
 * bo'laklarda. (habit_id, log_date) foydalanuvchi uchun noyob, shu sabab
 * tartib barqaror va sahifalar bir-birini takrorlamaydi.
 */
export async function getLogsBetween(userId: string, fromDate: string, toDate: string): Promise<CompactLog[]> {
  return fetchAllPages<CompactLog>((from, to) =>
    supabase
      .from('habit_logs')
      .select(COMPACT_LOG_COLUMNS)
      .eq('user_id', userId)
      .gte('log_date', fromDate)
      .lte('log_date', toDate)
      .order('log_date', { ascending: true })
      .order('habit_id', { ascending: true })
      .range(from, to) as any
  )
}

export async function getLogsByRange(userId: string, days: number) {
  const from = tashkentTodayAnchor();
  from.setDate(from.getDate() - days);
  const startDate = toDateStr(from);
  return fetchAllPages<any>((f, t) =>
    supabase
      .from('habit_logs')
      .select('*, habits(name, emoji, type)')
      .eq('user_id', userId)
      .gte('log_date', startDate)
      .order('log_date', { ascending: false })
      .order('habit_id', { ascending: true })
      .range(f, t)
  )
}

export async function getHealthLogsBetween(userId: string, fromDate: string, toDate: string) {
  return fetchAllPages<any>((from, to) =>
    supabase
      .from('health_logs')
      .select('*')
      .eq('user_id', userId)
      .gte('log_date', fromDate)
      .lte('log_date', toDate)
      .order('log_date', { ascending: true })
      .range(from, to)
  )
}

export async function getHealthLogsByRange(userId: string, days: number) {
  const from = tashkentTodayAnchor();
  from.setDate(from.getDate() - days);
  return getHealthLogsBetween(userId, toDateStr(from), toDateStr());
}

export async function getLast30DaysLogs(userId: string) {
  return getLogsByRange(userId, 30)
}

// ─── GROUP HABITS ──────────────────────────────────────────
export async function getGroupHabits(groupId: string) {
  const { data, error } = await supabase
    .from('group_habits')
    .select('*')
    .eq('group_id', groupId)
    .is('archived_at', null) // o'chirilgan odatlar arxivda (tarix saqlanadi)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data
}

// create_group_habit/update_group_habit/delete_group_habit RPC orqali —
// oddiy INSERT/UPDATE/DELETE emas, chunki bular bir vaqtning o'zida har
// bir a'zoning shaxsiy "Odatlar" ro'yxatidagi bog'langan nusxasini ham
// yaratadi/yangilaydi/deaktivatsiya qiladi (033-migratsiya, group_habit_links).
export async function addGroupHabit(
  groupId: string,
  name: string,
  emoji: string,
  type: 'positive' | 'negative' = 'positive',
  targetValue: number = 1,
  unit: string = '',
  extra: { approval_mode?: string; require_photo?: boolean; days_of_week?: number[]; auto_check?: string; require_voice?: boolean } = {}
) {
  const { data, error } = await supabase.rpc('create_group_habit', {
    p_group_id: groupId, p_name: name, p_emoji: emoji, p_type: type, p_target_value: targetValue, p_unit: unit,
    p_approval_mode: extra.approval_mode ?? null, p_require_photo: extra.require_photo ?? null, p_days: extra.days_of_week ?? null,
    p_auto_check: extra.auto_check ?? null,
    // 074: ovozli isbot (faqat yoqilganda — eski bazada ham ishlasin)
    ...(extra.require_voice ? { p_require_voice: true } : {}),
  })
  if (error) throw error
  return data
}

export async function updateGroupHabit(
  habitId: string,
  updates: {
    name?: string; emoji?: string; type?: 'positive' | 'negative'; target_value?: number; unit?: string;
    approval_mode?: string; require_photo?: boolean; days_of_week?: number[]; auto_check?: string; require_voice?: boolean;
  }
) {
  const { data, error } = await supabase.rpc('update_group_habit', {
    p_habit_id: habitId,
    p_name: updates.name, p_emoji: updates.emoji, p_type: updates.type,
    p_target_value: updates.target_value, p_unit: updates.unit,
    p_approval_mode: updates.approval_mode ?? null, p_require_photo: updates.require_photo ?? null,
    p_days: updates.days_of_week ?? null,
    p_auto_check: updates.auto_check ?? null,
    ...(typeof updates.require_voice === 'boolean' ? { p_require_voice: updates.require_voice } : {}),
  })
  if (error) throw error
  return data
}

export async function deleteGroupHabit(habitId: string) {
  const { error } = await supabase.rpc('delete_group_habit', { p_habit_id: habitId })
  if (error) throw error
}

// ─── STREAK FREEZE ───────────────────────────────────────────
// Oyiga bepul muzlatishlar soni — yagona manba. Bu son ilgari Dashboard.tsx
// (1) va HabitsLog.tsx (2) ichida alohida-alohida qattiq yozilgan bo'lib,
// ikki ekranda "qolgan muzlatish" soni har xil ko'rinardi. Endi faqat
// HabitsLog (Jurnal) shu doimiyni ishlatadi — muzlatish amali yagona shu
// yerda.
export const FREE_FREEZES_PER_MONTH = 2

export async function getStreakFreezes(userId: string): Promise<string[]> {
  const { data } = await supabase
    .from('streak_freezes')
    .select('freeze_date')
    .eq('user_id', userId)
  return (data || []).map((r: any) => r.freeze_date)
}

/**
 * Zanjirni muzlatish (050: use_streak_freeze) — faqat bugun yoki kecha;
 * limit: oyiga FREE_FREEZES_PER_MONTH + shu oy do'kondan sotib olinganlar.
 * Xato kodlari: date_not_allowed, already_frozen, no_freezes_left.
 */
export async function applyStreakFreeze(date: string): Promise<{ remaining: number }> {
  const { data, error } = await supabase.rpc('use_streak_freeze', { p_date: date })
  if (error) throw error
  return { remaining: Number((data as any)?.remaining ?? 0) }
}

export async function getMonthlyFreezeCount(userId: string): Promise<number> {
  const now = tashkentTodayAnchor()
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  const { count } = await supabase
    .from('streak_freezes')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('freeze_date', monthStart)
  return count || 0
}

// ─── KUNLIK VAZIFALAR (Daily Quests & Two-Way Reconciliation) ──────
export interface QuestDelta {
  questId: string;
  rewardCoins: number;
  rewardXp: number;
}

export interface ReconciliationResult {
  coins: number;
  score: number;
  coinsDelta: number;
  xpDelta: number;
  grantedQuests: QuestDelta[];
  revokedQuests: QuestDelta[];
}

export async function getTodayQuestClaims(userId: string): Promise<Set<string>> {
  const today = toDateStr()
  const { data } = await supabase
    .from('daily_quest_claims')
    .select('quest_id')
    .eq('user_id', userId)
    .eq('quest_date', today)
  return new Set((data || []).map((r) => r.quest_id))
}

// Kunlik vazifalar faqat serverda hisoblanadi (reconcile_daily_missions RPC:
// faqat o'zi uchun va faqat ochiq kun uchun). Mijozdagi zaxira hisoblash
// olib tashlandi — u profiles.coins'ni to'g'ridan-to'g'ri yozardi.
export async function reconcileDailyMissions(userId: string, dateStr?: string): Promise<ReconciliationResult> {
  const { data, error } = await supabase.rpc('reconcile_daily_missions', {
    p_user_id: userId,
    p_date: dateStr || toDateStr(),
  })
  if (error) throw error
  const r = (data || {}) as Partial<ReconciliationResult>
  return {
    coins: r.coins ?? 0,
    score: r.score ?? 0,
    coinsDelta: r.coinsDelta ?? 0,
    xpDelta: r.xpDelta ?? 0,
    grantedQuests: r.grantedQuests || [],
    revokedQuests: r.revokedQuests || [],
  }
}

export async function claimDailyQuest(userId: string, _questId: string): Promise<number> {
  const res = await reconcileDailyMissions(userId)
  return res.coins
}

export async function getExtraFreezeCount(userId: string): Promise<number> {
  const now = tashkentTodayAnchor()
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  // 083: "Oltin qalqon" (shield_gold_3d) — 3 ta muzlatish (use_streak_freeze bilan bir xil)
  const { data } = await supabase
    .from('coin_purchases')
    .select('item_id')
    .eq('user_id', userId)
    .in('item_id', ['streak_freeze', 'shield_gold_3d'])
    .gte('purchased_at', monthStart)
  return (data || []).reduce((n, r: { item_id: string }) => n + (r.item_id === 'shield_gold_3d' ? 3 : 1), 0)
}

export async function hasShopBadge(userId: string, itemId: string): Promise<boolean> {
  const { data } = await supabase
    .from('coin_purchases')
    .select('id')
    .eq('user_id', userId)
    .eq('item_id', itemId)
    .maybeSingle()
  return !!data
}

// Do'kondagi kosmetika (ramka/rang) egaligini bitta so'rovda tekshirish —
// har bir item uchun alohida hasShopBadge chaqirishdan qochish uchun.
export async function getOwnedItemIds(userId: string): Promise<Set<string>> {
  const { data } = await supabase
    .from('coin_purchases')
    .select('item_id')
    .eq('user_id', userId)
  return new Set((data || []).map((r) => r.item_id))
}

// Ramkalar va "Yaltiroq ism" muddatli (20 kun) — har bir bezak uchun ENG
// KECH tugash vaqtini qaytaradi (coin_purchases.expires_at, 056). Do'kon shundan
// "N kun qoldi" / "Yana sotib olish" holatini ko'rsatadi.
const COSMETIC_IDS = ['frame_bronze', 'frame_silver', 'frame_gold', 'username_glow']
export async function getCosmeticExpiries(userId: string): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  const { data, error } = await supabase
    .from('coin_purchases')
    .select('item_id, expires_at')
    .eq('user_id', userId)
    .in('item_id', COSMETIC_IDS)
  if (!error) {
    for (const row of (data || []) as { item_id: string; expires_at: string | null }[]) {
      if (!row.expires_at) continue
      const prev = map.get(row.item_id)
      if (!prev || new Date(row.expires_at) > new Date(prev)) map.set(row.item_id, row.expires_at)
    }
    return map
  }
  // 056 hali qo'llanmagan server: ramka — xariddan 30 kun, yaltirash — doimiy
  const { data: old } = await supabase
    .from('coin_purchases')
    .select('item_id, purchased_at')
    .eq('user_id', userId)
    .in('item_id', COSMETIC_IDS)
  for (const row of (old || []) as { item_id: string; purchased_at: string }[]) {
    const exp = row.item_id === 'username_glow'
      ? '2999-01-01T00:00:00Z'
      : new Date(new Date(row.purchased_at).getTime() + 30 * 86400000).toISOString()
    const prev = map.get(row.item_id)
    if (!prev || new Date(exp) > new Date(prev)) map.set(row.item_id, exp)
  }
  return map
}

// Foydalanuvchi kirganda yoki do'konni ochganda chaqiriladi — muddati o'tgan
// ramka va "Yaltiroq ism"ni serverda avtomatik yechadi va joriy
// (yechilgandan keyingi) ramkani qaytaradi.
export async function cleanupExpiredFrame(userId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('cleanup_expired_frame', { uid: userId })
  if (error) return null
  return data as string | null
}

// ─── ROUTINES & ROUTINE ITEMS ──────────────────────────────────────────────

// ─── KUN TARTIBI (063) ──────────────────────────────────────────────────
// Xatolar YASHIRILMAYDI: har bir funksiya muvaffaqiyatsiz bo'lsa RoutineError
// tashlaydi, UI foydalanuvchiga tushunarli sabab ko'rsatadi. Eslatmalarni
// bu yerda emas, useRoutineReminders (ilova darajasida) qo'yadi.

export type RoutineErrorCode = 'setup' | 'denied' | 'network' | 'unknown'

export class RoutineError extends Error {
  code: RoutineErrorCode
  constructor(code: RoutineErrorCode, message: string) {
    super(message)
    this.name = 'RoutineError'
    this.code = code
  }
}

function routineError(error: { message?: string; code?: string } | null | undefined): RoutineError {
  const msg = error?.message || ''
  const lower = msg.toLowerCase()
  const code = error?.code || ''
  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST204' || lower.includes('does not exist') || lower.includes('schema cache'))
    return new RoutineError('setup', st('routine_err_setup'))
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied') || code === 'PGRST301' || lower.includes('jwt'))
    return new RoutineError('denied', st('routine_err_denied'))
  if (lower.includes('fetch') || lower.includes('network') || lower.includes('timeout'))
    return new RoutineError('network', st('svc_offline'))
  return new RoutineError('unknown', msg || st('routine_err_unknown'))
}

async function run<T = any>(p: PromiseLike<{ data: T | null; error: any }>): Promise<T> {
  let res: { data: T | null; error: any }
  try {
    res = await p
  } catch (e: any) {
    throw routineError({ message: e?.message || 'network' })
  }
  if (res.error) throw routineError(res.error)
  return res.data as T
}

const toDbTime = (t: string) => (t.length === 5 ? `${t}:00` : t)

export type RoutineInput = {
  title: string
  time_start: string
  time_end: string
  icon_name?: string
  days_of_week?: number[]
  is_active?: boolean
}

export type RoutineItemInput = { id?: string; title: string; habit_id?: string | null; order_index?: number }

/** Erkin vazifa belgisi faqat shu kuni amal qiladi (Toshkent sanasi bo'yicha) */
function normalizeItems(raw: any[]): RoutineItem[] {
  const today = toDateStr()
  return (raw || [])
    .map((item: any) => {
      const day = item.updated_at ? tashkentDateOf(item.updated_at) : today
      return { ...item, is_completed_today: !!item.is_completed_today && day === today }
    })
    .sort((a: RoutineItem, b: RoutineItem) => (a.order_index ?? 0) - (b.order_index ?? 0))
}

function tashkentDateOf(iso: string): string {
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return ''
  return new Date(t + 5 * 3600 * 1000).toISOString().slice(0, 10)
}

export async function fetchRoutines(userId: string): Promise<Routine[]> {
  const data = await run<any[]>(
    supabase
      .from('routines')
      .select('*, routine_items(*)')
      .eq('user_id', userId)
      .order('time_start', { ascending: true })
  )
  return (data || []).map(({ routine_items, ...r }: any) => ({ ...r, items: normalizeItems(routine_items) }))
}

export async function createRoutine(userId: string, input: RoutineInput, items: RoutineItemInput[] = []): Promise<Routine> {
  const routine = await run<any>(
    supabase
      .from('routines')
      .insert({
        user_id: userId,
        title: input.title.trim(),
        time_start: toDbTime(input.time_start),
        time_end: toDbTime(input.time_end),
        icon_name: input.icon_name || 'Sun',
        days_of_week: input.days_of_week?.length ? input.days_of_week : [1, 2, 3, 4, 5, 6, 7],
        is_active: input.is_active ?? true,
      })
      .select('*')
      .single()
  )
  if (items.length === 0) return { ...routine, items: [] }
  try {
    const created = await run<any[]>(
      supabase
        .from('routine_items')
        .insert(items.map((it, idx) => ({ routine_id: routine.id, title: it.title.trim(), habit_id: it.habit_id || null, order_index: idx })))
        .select('*')
    )
    return { ...routine, items: normalizeItems(created) }
  } catch (e) {
    // Yarim yaratilgan tartib qolmasin
    await supabase.from('routines').delete().eq('id', routine.id)
    throw e
  }
}

/**
 * Tahrirlash: mavjud bandlar joyida yangilanadi (bugungi belgisi saqlanadi),
 * yangilari qo'shiladi, olib tashlanganlari o'chiriladi.
 */
export async function updateRoutine(routineId: string, input: Partial<RoutineInput>, items?: RoutineItemInput[]): Promise<Routine> {
  const patch: Record<string, unknown> = {}
  if (input.title !== undefined) patch.title = input.title.trim()
  if (input.time_start) patch.time_start = toDbTime(input.time_start)
  if (input.time_end) patch.time_end = toDbTime(input.time_end)
  if (input.icon_name) patch.icon_name = input.icon_name
  if (input.days_of_week) patch.days_of_week = input.days_of_week
  if (input.is_active !== undefined) patch.is_active = input.is_active

  const routine = Object.keys(patch).length
    ? await run<any>(supabase.from('routines').update(patch).eq('id', routineId).select('*').single())
    : await run<any>(supabase.from('routines').select('*').eq('id', routineId).single())

  if (items !== undefined) {
    const existing = await run<any[]>(supabase.from('routine_items').select('id').eq('routine_id', routineId))
    const keep = new Set(items.filter((it) => it.id).map((it) => it.id as string))
    const removed = (existing || []).map((r: any) => r.id as string).filter((id) => !keep.has(id))
    if (removed.length) await run(supabase.from('routine_items').delete().in('id', removed))
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx]
      const row = { title: it.title.trim(), habit_id: it.habit_id || null, order_index: idx }
      if (it.id) await run(supabase.from('routine_items').update(row).eq('id', it.id))
      else await run(supabase.from('routine_items').insert({ ...row, routine_id: routineId }))
    }
  }

  const fresh = await run<any[]>(supabase.from('routine_items').select('*').eq('routine_id', routineId))
  return { ...routine, items: normalizeItems(fresh) }
}

export async function deleteRoutine(routineId: string): Promise<void> {
  await run(supabase.from('routines').delete().eq('id', routineId))
}

/** Erkin vazifa belgisi. Odatga bog'langan band odatning o'zi orqali belgilanadi (markHabitOnDate). */
export async function setRoutineItemDone(itemId: string, done: boolean): Promise<void> {
  await run(
    supabase
      .from('routine_items')
      .update({ is_completed_today: done, updated_at: new Date().toISOString() })
      .eq('id', itemId)
  )
}
