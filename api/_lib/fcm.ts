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
  })
  if (!res.ok) throw new Error(`oauth_${res.status}`)
  const j: any = await res.json()
  cached = { token: j.access_token, until: now + 55 * 60_000, email: sa.client_email }
  return cached.token
}

export type PushMessage = { title: string; body: string; data: Record<string, string>; tag?: string }

/** 'ok' | 'gone' (token eskirgan — o'chirish kerak) | 'error' */
export async function sendToToken(sa: ServiceAccount, token: string, accessTok: string, msg: PushMessage): Promise<'ok' | 'gone' | 'error'> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessTok}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: msg.title, body: msg.body },
        data: msg.data,
        android: {
          priority: 'high',
          notification: { channel_id: 'groups', icon: 'ic_stat_notification', color: '#10B981', ...(msg.tag ? { tag: msg.tag } : {}) },
        },
      },
    }),
  })
  if (res.ok) return 'ok'
  if (res.status === 404) return 'gone'
  const text = await res.text().catch(() => '')
  if (res.status === 400 && /registration-token|INVALID_ARGUMENT.*token|UNREGISTERED/i.test(text)) return 'gone'
  return 'error'
}
