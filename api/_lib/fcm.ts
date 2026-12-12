// FCM HTTP v1 — kutubxonasiz: xizmat hisobi (service account) bilan RS256 JWT,
// Google OAuth token (55 daqiqa keshda), so'ng messages:send.
// Kalit faqat Vercel env'da: FCM_SERVICE_ACCOUNT = Firebase'dan yuklangan JSON.
import { createSign } from 'crypto'

export type ServiceAccount = { project_id: string; client_email: string; private_key: string }

export function readServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw) return null
  try {
    const j = JSON.parse(raw)
    if (!j?.project_id || !j?.client_email || !j?.private_key) return null
    // Env'ga qo'yilganda \n matn bo'lib qolishi mumkin
    return { project_id: j.project_id, client_email: j.client_email, private_key: String(j.private_key).replace(/\\n/g, '\n') }
  } catch {
    return null
  }
}

const b64url = (v: string | Buffer) => Buffer.from(v).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

export function signJwt(sa: ServiceAccount, nowSec: number): string {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  }))
  const signer = createSign('RSA-SHA256')
  signer.update(`${header}.${claims}`)
  return `${header}.${claims}.${b64url(signer.sign(sa.private_key))}`
}

let cached: { token: string; until: number; email: string } | null = null

/** Tashqi so'rov osilib qolsa funksiya vaqti tugaguncha kutmaymiz */
const TIMEOUT_MS = 8000

/** Google tokenni rad etsa (401) — keshni tashlab, yangisini olamiz */
export function resetAccessToken() { cached = null }

export async function accessToken(sa: ServiceAccount): Promise<string> {
  const now = Date.now()
  if (cached && cached.email === sa.client_email && cached.until > now) return cached.token
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: signJwt(sa, Math.floor(now / 1000)),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`oauth_${res.status}`)
  const j: any = await res.json()
  // Bo'sh javob 55 daqiqaga keshlanib qolmasin
  if (typeof j?.access_token !== 'string' || !j.access_token) throw new Error('oauth_empty')
  cached = { token: j.access_token, until: now + 55 * 60_000, email: sa.client_email }
  return cached.token
}

export type PushMessage = { title: string; body: string; data: Record<string, string>; tag?: string }

/**
 * 'ok' | 'gone' (token o'lik — o'chirish kerak) | 'auth' (kirish tokeni rad
 * etildi — yangilab qayta urinish) | 'retry' (vaqtinchalik: 429 / 5xx) | 'error'
 */
export type SendResult = 'ok' | 'gone' | 'auth' | 'retry' | 'error'

/** FCM v1 xato javobini tasniflash (sof — test qilinadi) */
export function classifyFcmError(status: number, bodyText: string): Exclude<SendResult, 'ok'> {
  let code = ''
  let message = ''
  try {
    const err = JSON.parse(bodyText)?.error
    message = String(err?.message || '')
    const detail = Array.isArray(err?.details) ? err.details.find((d: any) => typeof d?.errorCode === 'string') : null
    code = String(detail?.errorCode || err?.status || '')
  } catch { /* JSON emas */ }
  if (status === 404 || code === 'UNREGISTERED' || code === 'NOT_FOUND') return 'gone'
  // Boshqa Firebase loyihasining tokeni — bu loyihadan hech qachon yetib bormaydi
  if (code === 'SENDER_ID_MISMATCH') return 'gone'
  // Yaroqsiz token (ro'yxatdan o'tgan qator axlat) — faqat xato aynan token haqida bo'lsa
  if (status === 400 && code === 'INVALID_ARGUMENT' && /registration token|not a valid FCM/i.test(message)) return 'gone'
  if (status === 401) return 'auth'
  if (status === 429 || status >= 500) return 'retry'
  return 'error'
}

export async function sendToToken(sa: ServiceAccount, token: string, accessTok: string, msg: PushMessage): Promise<SendResult> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessTok}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      message: {
        token,
        notification: { title: msg.title, body: msg.body },
        data: msg.data,
        android: {
          priority: 'high',
          // Telefon o'chiq bo'lsa bir kundan keyin eskirgan xabar kelmasin (standart — 4 hafta)
          ttl: '86400s',
          notification: { channel_id: 'groups', icon: 'ic_stat_notification', color: '#10B981', ...(msg.tag ? { tag: msg.tag } : {}) },
        },
      },
    }),
  })
  if (res.ok) return 'ok'
  return classifyFcmError(res.status, await res.text().catch(() => ''))
}
