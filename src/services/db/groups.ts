// db/groups.ts — Guruhlar, guruh odatlari, maqsadlar, guruh reytingi, kichik jamoalar, Telegram havolasi.
// Eski importlar uchun hammasi src/services/db.ts orqali qayta eksport qilinadi.

import { supabase } from '../supabase'
import { tashkentTodayAnchor, toDateStr } from '../../utils/date'
import { st } from '../../utils/serviceT'
import { PUBLIC_PROFILE_COLUMNS, fetchAllPages } from './core'

// ─── GROUPS ────────────────────────────────────────────────
// Yaratish va qo'shilish faqat server RPC orqali (064-migratsiya): guruh,
// taklif kodi va sardorlik yozuvi bitta tranzaksiyada; qo'shilganda rol
// doim 'member'. Mijoz group_members/groups ga to'g'ridan-to'g'ri yoza olmaydi.
export async function createGroup(name: string, _adminId?: string) {
  const { data, error } = await supabase.rpc('create_group', { p_name: name })
  if (error) throw new Error(st('svc_group_create_error'))
  return data
}

// 072: ochiq guruhga darhol qo'shiladi; "so'rov orqali" guruhda — sardorga
// so'rov ketadi ({ status: 'requested', group: { id, name } }).
export async function joinGroup(inviteCode: string, _userId?: string): Promise<{ status: 'joined' | 'requested'; group: any }> {
  const { data, error } = await supabase.rpc('join_or_request_group', { p_code: inviteCode })
  // 076: to'la guruh — xato emas, holat (sardorga xabar ketgan)
  if (!error && (data as any)?.status === 'full') throw new Error(st('svc_group_full'))
  // 087: noto'g'ri kod — holat (urinish saqlanadi)
  if (!error && (data as any)?.status === 'invalid') throw new Error(st('svc_group_not_found'))
  if (error) {
    const msg = error.message || ''
    if (msg.includes('group_full')) throw new Error(st('svc_group_full'))
    if (msg.includes('group_not_found')) throw new Error(st('svc_group_not_found'))
    if (msg.includes('already_member')) throw new Error(st('svc_group_already_member'))
    if (msg.includes('invite_expired')) throw new Error(st('svc_group_invite_expired'))
    if (msg.includes('request_limit')) throw new Error(st('svc_group_request_limit'))
    if (msg.includes('too_many_attempts')) throw new Error(st('svc_group_too_many_attempts'))
    if (msg.includes('kicked_from_group')) throw new Error(st('svc_group_kicked'))
    throw new Error(st('svc_group_join_error'))
  }
  return data as { status: 'joined' | 'requested'; group: any }
}

// Oddiy a'zo darhol chiqadi. Asosiy sardor uchun: yagona a'zo bo'lsa guruh
// butunlay o'chadi, aks holda server 'owner_must_transfer' xatosini
// qaytaradi — avval Egalikni topshirish kerak.
export async function leaveGroup(groupId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_group', { p_group_id: groupId })
  if (error) throw error
}

// Sardor yoki co-admin chaqira oladi; asosiy sardorni chiqarib bo'lmaydi
// (serverda tekshiriladi).
export async function kickMember(groupId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('kick_member', { p_group_id: groupId, p_user_id: userId })
  if (error) throw error
}

// Faqat asosiy sardor chaqira oladi — guruhni butunlay o'chiradi (barcha
// odatlar, loglar, a'zolik yozuvlari kaskad orqali tozalanadi).
export async function deleteGroup(groupId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_group', { p_group_id: groupId })
  if (error) throw error
}

// Faqat asosiy sardor: biror a'zoni co-admin qiladi yoki co-admin
// huquqini olib tashlaydi.
export async function setGroupMemberRole(groupId: string, userId: string, role: 'admin' | 'member'): Promise<void> {
  const { error } = await supabase.rpc('set_group_member_role', { p_group_id: groupId, p_user_id: userId, p_role: role })
  if (error) throw error
}

// Faqat asosiy sardor: guruh egaligini boshqa a'zoga to'liq topshiradi
// (groups.admin_id o'zgaradi, yangi egaga avtomatik co-admin roli beriladi).
export async function transferGroupOwnership(groupId: string, newOwnerId: string): Promise<void> {
  const { error } = await supabase.rpc('transfer_group_ownership', { p_group_id: groupId, p_new_owner_id: newOwnerId })
  if (error) throw error
}

export async function getMyGroups(userId: string) {
  const { data, error } = await supabase
    .from('group_members')
    .select('*, groups(*, admin_profile:profiles!admin_id(id, display_name, username, avatar_url, avatar_color, telegram_private))')
    .eq('user_id', userId)
  if (error) throw error
  return data || []
}

export async function getGroupMembers(groupId: string) {
  const { data, error } = await supabase
    .from('group_members')
    .select(`*, profiles(${PUBLIC_PROFILE_COLUMNS})`)
    .eq('group_id', groupId)
  if (error) throw error
  return data
}

// ─── GROUP RATING ──────────────────────────────────────────
// Reyting uchun faqat tasdiqlangan (yoki avtomatik tasdiqlangan) bajarilishlar.
// Ball mijozda hisoblanadi (utils/groupScore.ts): 1 bajarilish = 1 ball.
// Eski loglarda approval_status bo'sh — ular tasdiqlangan hisoblanadi.
export async function getGroupScoreLogs(groupId: string): Promise<{ user_id: string; log_date: string }[]> {
  return fetchAllPages((from, to) => supabase
    .from('group_habit_logs')
    .select('id, user_id, log_date')
    .eq('group_id', groupId)
    .eq('completed', true)
    .or('approval_status.is.null,approval_status.in.(approved,auto)')
    .order('id')
    .range(from, to))
}

export type GroupWeekWinner = { user_id: string; display_name: string; score: number; reward: number; already_settled: boolean }

// O'tgan (tugagan) haftaning g'olibini hisoblab, hali yozilmagan bo'lsa
// bonus tanga beradi — a'zo guruh sahifasini ochganda chaqiriladi (cron
// shart emas, cleanup_expired_frame() bilan bir xil o'z-o'zini tuzatish
// naqshi). Hech kim faol bo'lmagan hafta uchun null qaytaradi.
export async function settleGroupWeek(groupId: string): Promise<GroupWeekWinner | null> {
  const { data, error } = await supabase.rpc('settle_group_week', { p_group_id: groupId })
  if (error) return null
  return (data && data[0]) || null
}

// ─── GROUP LOGS ────────────────────────────────────────────
// log_group_habit RPC orqali — oddiy upsert emas, chunki approval_status
// ustuniga to'g'ridan-to'g'ri yozish (003-migratsiyadagi xavfsizlik
// GRANT'i tufayli) faqat INSERT'da ishlaydi, EDIT/qayta yuborishda
// "permission denied" beradi. RPC serverda auth.uid()ni tekshirib, har
// safar approval_status'ni 'pending'ga qaytaradi (qayta ko'rib chiqish).
export async function logGroupHabit(
  groupHabitId: string,
  groupId: string,
  _userId: string,
  completed: boolean,
  reps = 1,
  proofNote?: string,
  proofPath?: string | null,
  // G9 (071): taymer seansi yoki Health Connect qiymati — maqsadga yetsa darhol hisoblanadi
  verify: { timerId?: string | null; metric?: number | null; voicePath?: string | null; voiceSeconds?: number | null } = {}
) {
  const today = toDateStr()
  const { data, error } = await supabase.rpc('log_group_habit', {
    p_group_habit_id: groupHabitId,
    p_group_id: groupId,
    p_log_date: today,
    p_completed: completed,
    p_reps: reps,
    p_proof_note: proofNote || null,
    p_proof_path: proofPath || null,
    ...(verify.timerId ? { p_timer_id: verify.timerId } : {}),
    ...(typeof verify.metric === 'number' ? { p_metric: Math.round(verify.metric) } : {}),
    // G12 (074): ovozli isbot
    ...(verify.voicePath ? { p_voice_path: verify.voicePath, p_voice_seconds: Math.round(verify.voiceSeconds || 0) } : {}),
  })
  if (error) {
    if ((error.message || '').includes('date_locked')) throw new Error(st('sync_err_date_locked'))
    throw error
  }
  return data
}

export async function getTodayGroupLogs(groupId: string, userId: string) {
  const today = toDateStr()
  const { data, error } = await supabase
    .from('group_habit_logs')
    .select('*')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .eq('log_date', today)
  if (error) throw error
  return data
}

// O'tgan kunlardagi (bugundan oldingi 7 kun) rad etilgan loglarim — a'zo
// sababni ko'rishi uchun. Bugungi log odat qatorining o'zida ko'rinadi.
export async function getMyRecentGroupRejections(groupId: string, userId: string) {
  const today = toDateStr()
  const from = new Date(tashkentTodayAnchor())
  from.setDate(from.getDate() - 7)
  const { data, error } = await supabase
    .from('group_habit_logs')
    .select('id, log_date, reject_reason, group_habit_id, group_habits(name, emoji)')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .eq('approval_status', 'rejected')
    .gte('log_date', toDateStr(from))
    .lt('log_date', today)
    .order('log_date', { ascending: false })
    .limit(5)
  if (error) throw error
  return data || []
}

export async function getPendingGroupApprovals(groupId: string) {
  const { data, error } = await supabase
    .from('group_habit_logs')
    .select('*, profiles!user_id(display_name, full_name, avatar_color, avatar_url, username), group_habits(name, emoji, target_value, unit)')
    .eq('group_id', groupId)
    .eq('approval_status', 'pending')
    .eq('completed', true)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

// ─── GROUP TELEGRAM LINK ──────────────────────────────────────
// Sardor yoki co-admin (065-migratsiya). Server faqat t.me / telegram.me
// havolasi yoki @nomni qabul qiladi ('invalid_link'); saqlangan qiymatni
// qaytaradi (bo'sh — havola o'chirildi).
export async function renameGroup(groupId: string, name: string): Promise<string> {
  const { data, error } = await supabase.rpc('rename_group', { p_group_id: groupId, p_name: name })
  if (error) throw error
  return data as string
}

export async function updateGroupTelegramLink(groupId: string, link: string | null): Promise<string | null> {
  const { data, error } = await supabase.rpc('set_group_telegram_link', { p_group_id: groupId, p_link: link })
  if (error) throw error
  return (data as string | null) ?? null
}

// ─── GURUH ICHIDAGI ALOQA (067) ───────────────────────────────
// Lenta: tasdiqlangan bajarilishlar + "bugun kim belgilamadi" uchun bugungi loglar.
export async function getGroupFeedLogs(groupId: string, fromDate: string) {
  const { data, error } = await supabase
    .from('group_habit_logs')
    .select('*, group_habits(name, emoji)')
    .eq('group_id', groupId)
    .gte('log_date', fromDate)
    .order('created_at', { ascending: false })
    .limit(300)
  if (error) throw error
  return (data || []) as any[]
}

export async function getGroupReactions(groupId: string, logIds: string[]) {
  if (logIds.length === 0) return []
  const { data, error } = await supabase
    .from('group_log_reactions')
    .select('log_id, user_id, kind')
    .eq('group_id', groupId)
    .in('log_id', logIds)
  if (error) throw error
  return (data || []) as { log_id: string; user_id: string; kind: string }[]
}

/** true — qo'shildi, false — olib tashlandi */
export async function toggleGroupReaction(logId: string, kind: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('toggle_group_reaction', { p_log_id: logId, p_kind: kind })
  if (error) throw error
  return !!data
}

export async function getMyNudgesToday(groupId: string, userId: string, today: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('group_nudges')
    .select('to_user')
    .eq('group_id', groupId)
    .eq('from_user', userId)
    .eq('nudge_date', today)
  if (error) throw error
  return (data || []).map((r: any) => r.to_user)
}

export async function nudgeMember(groupId: string, userId: string) {
  const { error } = await supabase.rpc('nudge_member', { p_group_id: groupId, p_user_id: userId })
  if (error) throw error
}

export async function setGroupAnnouncement(groupId: string, text: string | null) {
  const { data, error } = await supabase.rpc('set_group_announcement', { p_group_id: groupId, p_text: text })
  if (error) throw error
  return data as { announcement: string | null; announcement_at: string | null }
}

export async function setGroupRatingMode(groupId: string, mode: string): Promise<string> {
  const { data, error } = await supabase.rpc('set_group_rating_mode', { p_group_id: groupId, p_mode: mode })
  if (error) throw error
  return data as string
}

// ─── RASMLI ISBOT (068) ───────────────────────────────────────
// Ombor: group-proofs (yopiq). Yo'l: <guruh>/<foydalanuvchi>/<sana>-<id>.jpg —
// server faqat o'z papkasidagi rasmni qabul qiladi.
const PROOF_BUCKET = 'group-proofs'
export const PROOF_KEEP_DAYS = 14

export async function uploadGroupProof(groupId: string, userId: string, blob: Blob): Promise<string> {
  const rand = (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16)
  const path = `${groupId}/${userId}/${toDateStr()}-${rand}.jpg`
  const { error } = await supabase.storage.from(PROOF_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
  return path
}

/** Imzolangan havolalar (1 soat) — faqat guruh a'zolari oladi */
export async function getProofUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {}
  const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrls(paths, 3600)
  if (error) throw error
  const out: Record<string, string> = {}
  for (const r of data || []) if (r.path && r.signedUrl && !r.error) out[r.path] = r.signedUrl
  return out
}

/** O'zimning eski rasmlarimni o'chirish (joy tejash). Xato bo'lsa — jim. */
export async function cleanupOldGroupProofs(groupId: string, userId: string): Promise<number> {
  const folder = `${groupId}/${userId}`
  const { data, error } = await supabase.storage.from(PROOF_BUCKET).list(folder, { limit: 100, sortBy: { column: 'created_at', order: 'asc' } })
  if (error || !data) return 0
  const cutoff = Date.now() - PROOF_KEEP_DAYS * 86_400_000
  const old = data.filter((f: any) => f.created_at && Date.parse(f.created_at) < cutoff).map((f: any) => `${folder}/${f.name}`)
  if (old.length === 0) return 0
  const { error: rmError } = await supabase.storage.from(PROOF_BUCKET).remove(old)
  return rmError ? 0 : old.length
}

// ─── GROUP SUBTEAMS ───────────────────────────────────────────
export async function getGroupSubteams(groupId: string) {
  const { data, error } = await supabase
    .from('group_subteams')
    .select(`id, name, emoji, created_by, created_at,
      group_subteam_members(user_id, profiles(id, display_name, full_name, avatar_color, avatar_url, username))`)
    .eq('group_id', groupId)
    .order('created_at')
  if (error) throw error
  return data || []
}

export async function createSubteam(groupId: string, name: string, emoji: string, createdBy: string) {
  const { data, error } = await supabase
    .from('group_subteams')
    .insert({ group_id: groupId, name, emoji, created_by: createdBy })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function addSubteamMember(subteamId: string, userId: string) {
  const { error } = await supabase
    .from('group_subteam_members')
    .insert({ subteam_id: subteamId, user_id: userId })
  if (error && error.code !== '23505') throw error
}

export async function removeSubteamMember(subteamId: string, userId: string) {
  const { error } = await supabase
    .from('group_subteam_members')
    .delete()
    .eq('subteam_id', subteamId)
    .eq('user_id', userId)
  if (error) throw error
}

export async function deleteSubteam(subteamId: string) {
  const { error } = await supabase
    .from('group_subteams')
    .delete()
    .eq('id', subteamId)
  if (error) throw error
}

// ─── MUSOBAQALAR (069) ────────────────────────────────────────
// Yaratish/o'chirish — faqat sardor (RPC). Natija ilovada hisoblanadi
// (utils/groupChallenge.ts); yakun va maqsad xabarlari — settle orqali.
export async function getGroupChallenges(groupId: string, fromEnd: string) {
  const { data, error } = await supabase
    .from('group_challenges')
    .select('*, group_habits(name, emoji, unit, days_of_week)')
    .eq('group_id', groupId)
    .gte('end_date', fromEnd)
    .order('start_date', { ascending: false })
    .limit(20)
  if (error) throw error
  return (data || []) as any[]
}

/** Musobaqa muddatidagi tasdiqlangan loglar (miqdor bilan) */
export async function getChallengeLogs(groupId: string, fromDate: string): Promise<{ user_id: string; log_date: string; group_habit_id: string; reps: number | null }[]> {
  return fetchAllPages((from, to) => supabase
    .from('group_habit_logs')
    .select('id, user_id, log_date, group_habit_id, reps')
    .eq('group_id', groupId)
    .eq('completed', true)
    .gte('log_date', fromDate)
    .or('approval_status.is.null,approval_status.in.(approved,auto)')
    .order('id')
    .range(from, to))
}

export async function createGroupChallenge(groupId: string, c: {
  title: string; kind: 'daily' | 'team'; groupHabitId: string | null; target: number | null; startDate: string; endDate: string;
}) {
  const { data, error } = await supabase.rpc('create_group_challenge', {
    p_group_id: groupId,
    p_title: c.title,
    p_kind: c.kind,
    p_group_habit_id: c.groupHabitId,
    p_target: c.target,
    p_start_date: c.startDate,
    p_end_date: c.endDate,
  })
  if (error) throw error
  return data as any
}

export async function deleteGroupChallenge(challengeId: string) {
  const { error } = await supabase.rpc('delete_group_challenge', { p_challenge_id: challengeId })
  if (error) throw error
}

export async function settleGroupChallenges(groupId: string) {
  const { error } = await supabase.rpc('settle_group_challenges', { p_group_id: groupId })
  if (error) throw error
}

// ─── TA'LIM REJIMI (070) ──────────────────────────────────────
// Guruh turi: 'friends' | 'class' — faqat egasi o'zgartiradi.
export async function setGroupKind(groupId: string, kind: 'friends' | 'class') {
  const { data, error } = await supabase.rpc('set_group_kind', { p_group_id: groupId, p_kind: kind })
  if (error) throw error
  return data as { kind: string; rating_mode: string }
}

/** Bugun hali belgilamaganlarga turtki (faqat sardor/co-admin). Yuborilganlar soni. */
export async function nudgeWaiting(groupId: string): Promise<number> {
  const { data, error } = await supabase.rpc('nudge_waiting', { p_group_id: groupId })
  if (error) throw error
  return Number(data) || 0
}

// ─── AVTOMATIK TEKSHIRUV (071) ────────────────────────────────
// Taymer: boshlanish vaqti serverda; ochiq seans bo'lsa o'shani qaytaradi.
export type GroupTimerSession = { id: string; group_habit_id: string; log_date: string; started_at: string }

export async function startGroupTimer(groupHabitId: string): Promise<GroupTimerSession> {
  const { data, error } = await supabase.rpc('start_group_timer', { p_group_habit_id: groupHabitId })
  if (error) throw error
  return data as GroupTimerSession
}

export async function cancelGroupTimer(sessionId: string) {
  const { error } = await supabase.rpc('cancel_group_timer', { p_session_id: sessionId })
  if (error) throw error
}

/** Bugungi ochiq taymerlar (o'ziniki — RLS) */
export async function getOpenGroupTimers(groupId: string): Promise<GroupTimerSession[]> {
  const { data, error } = await supabase
    .from('group_timer_sessions')
    .select('id, group_habit_id, log_date, started_at')
    .eq('group_id', groupId)
    .eq('log_date', toDateStr())
    .is('used_at', null)
  if (error) throw error
  return (data || []) as GroupTimerSession[]
}

/** Ishonch bali: sardorga — hamma a'zolar, oddiy a'zoga — faqat o'zi */
export async function getGroupTrust(groupId: string): Promise<{ user_id: string; good: number; bad: number; trusted: boolean }[]> {
  const { data, error } = await supabase.rpc('get_group_trust', { p_group_id: groupId })
  if (error) throw error
  return (data || []) as any[]
}

export async function setGroupTrustAuto(groupId: string, on: boolean) {
  const { data, error } = await supabase.rpc('set_group_trust_auto', { p_group_id: groupId, p_on: on })
  if (error) throw error
  return data as { trust_auto: boolean }
}

// ─── BOSHQARUV (072) ──────────────────────────────────────────
/** Yangi taklif kodi; validDays — 1..30 kun yoki null (muddatsiz) */
export async function resetGroupInvite(groupId: string, validDays: number | null) {
  const { data, error } = await supabase.rpc('reset_group_invite', { p_group_id: groupId, p_valid_days: validDays })
  if (error) throw error
  return data as { invite_code: string; invite_expires_at: string | null }
}

export async function setGroupJoinMode(groupId: string, mode: 'open' | 'request') {
  const { data, error } = await supabase.rpc('set_group_join_mode', { p_group_id: groupId, p_mode: mode })
  if (error) throw error
  return data as { join_mode: string }
}

/** Kutilayotgan qo'shilish so'rovlari (faqat sardorga ko'rinadi — RLS) */
export async function getJoinRequests(groupId: string) {
  const { data, error } = await supabase
    .from('group_join_requests')
    .select(`id, user_id, created_at, profiles(${PUBLIC_PROFILE_COLUMNS})`)
    .eq('group_id', groupId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data || []) as any[]
}

export async function decideJoinRequest(requestId: string, approve: boolean) {
  const { error } = await supabase.rpc('decide_join_request', { p_request_id: requestId, p_approve: approve })
  if (error) throw error
}

export async function setGroupMuted(groupId: string, muted: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc('set_group_muted', { p_group_id: groupId, p_muted: muted })
  if (error) throw error
  return !!data
}

/** Analitika va hisobot uchun loglar (har holatda); server 1000 qatordan bo'lib beradi */
export type GroupInsightLog = { user_id: string; group_habit_id: string; log_date: string; approval_status: string | null; completed: boolean | null }
export async function getGroupInsightLogs(groupId: string, from: string, to?: string): Promise<GroupInsightLog[]> {
  const PAGE = 1000
  const out: GroupInsightLog[] = []
  for (let page = 0; page < 30; page++) {
    let q = supabase
      .from('group_habit_logs')
      .select('id, user_id, group_habit_id, log_date, approval_status, completed')
      .eq('group_id', groupId)
      .gte('log_date', from)
    if (to) q = q.lte('log_date', to)
    const { data, error } = await q.order('id').range(page * PAGE, page * PAGE + PAGE - 1)
    if (error) throw error
    out.push(...((data || []) as GroupInsightLog[]))
    if (!data || data.length < PAGE) break
  }
  return out
}

// ─── NISHONLAR (073) ──────────────────────────────────────────
export type GroupBadgeRow = { id: string; badge: string; period: string | null; earned_at: string }

/** Yangi nishonlarni hisoblaydi (guruh ochilganda); yangi olinganlarini qaytaradi */
export async function settleGroupBadges(groupId: string): Promise<GroupBadgeRow[]> {
  const { data, error } = await supabase.rpc('settle_group_badges', { p_group_id: groupId })
  if (error) throw error
  return (data || []) as GroupBadgeRow[]
}

export async function getGroupBadges(groupId: string): Promise<GroupBadgeRow[]> {
  const { data, error } = await supabase
    .from('group_badges')
    .select('id, badge, period, earned_at')
    .eq('group_id', groupId)
    .order('earned_at', { ascending: false })
  if (error) throw error
  return (data || []) as GroupBadgeRow[]
}

// ─── IZOHLAR VA OVOZLI ISBOT (074) ────────────────────────────
/** Ovozli isbot: <guruh>/<men>/<sana>-<tasodifiy>.<kengaytma> */
export async function uploadGroupVoice(groupId: string, userId: string, blob: Blob, ext: string, mime: string): Promise<string> {
  const rand = (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16)
  const path = `${groupId}/${userId}/${toDateStr()}-${rand}.${ext}`
  const { error } = await supabase.storage.from(PROOF_BUCKET).upload(path, blob, { contentType: mime, upsert: false })
  if (error) throw error
  return path
}

export type GroupComment = { id: string; log_id: string; user_id: string; body: string; hidden: boolean; created_at: string }

export async function getGroupComments(groupId: string, logIds: string[]): Promise<GroupComment[]> {
  if (logIds.length === 0) return []
  const { data, error } = await supabase
    .from('group_log_comments')
    .select('id, log_id, user_id, body, hidden, created_at')
    .eq('group_id', groupId)
    .in('log_id', logIds)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data || []) as GroupComment[]
}

export async function addGroupComment(logId: string, body: string): Promise<GroupComment> {
  const { data, error } = await supabase.rpc('add_group_comment', { p_log_id: logId, p_body: body })
  if (error) throw error
  return data as GroupComment
}

export async function deleteGroupComment(commentId: string) {
  const { error } = await supabase.rpc('delete_group_comment', { p_comment_id: commentId })
  if (error) throw error
}

/** Shikoyat; qaytaradi — izoh yashirildimi */
export async function reportGroupComment(commentId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('report_group_comment', { p_comment_id: commentId })
  if (error) throw error
  return !!data
}

export async function restoreGroupComment(commentId: string) {
  const { error } = await supabase.rpc('restore_group_comment', { p_comment_id: commentId })
  if (error) throw error
}

// ─── A'ZOLAR LIMITI (076) ─────────────────────────────────────
/** {count, limit, star} — faqat a'zolar; 076 bo'lmasa null */
export async function getGroupCapacity(groupId: string): Promise<{ count: number; limit: number; star: boolean } | null> {
  const { data, error } = await supabase.rpc('group_capacity', { p_group_id: groupId })
  if (error) return null
  return data as any
}
