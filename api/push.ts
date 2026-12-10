import { createClient } from '@supabase/supabase-js'
import { readServiceAccount, accessToken, sendToToken } from './_lib/fcm.js'
import { pushText } from './_lib/pushText.js'

const SUPABASE_URL = 'https://kiwrqzetpyobaemrsquq.supabase.co'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// G13 (075): bazadagi trigger (pg_net) yangi guruh bildirishnomasi id'sini
// yuboradi. Sir kalit kerak emas: bildirishnoma faqat bir marta (pushed_at),
// 10 daqiqa ichida va faqat 'group_%' turida yuboriladi — id'ni bilgan
// begona ham ortiqcha narsa yubora olmaydi.
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).end()
  const id = req.body?.id
  if (typeof id !== 'string' || !UUID.test(id)) return res.status(400).json({ ok: false })

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const sa = readServiceAccount(process.env.FCM_SERVICE_ACCOUNT)
  if (!serviceKey || !sa) return res.status(200).json({ ok: false, reason: 'not_configured' })

  const db = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  // Bir marta: pushed_at bo'sh bo'lsa band qilamiz
  const since = new Date(Date.now() - 10 * 60_000).toISOString()
  const { data: n } = await db
    .from('notifications')
    .update({ pushed_at: new Date().toISOString() })
    .eq('id', id)
    .is('pushed_at', null)
    .gte('created_at', since)
    .like('type', 'group_%')
    .select('id, user_id, title, body, type, link')
    .maybeSingle()
  if (!n?.user_id) return res.status(200).json({ ok: true, sent: 0 })

  const { data: devices } = await db.from('push_devices').select('token, lang').eq('user_id', n.user_id)
  if (!devices?.length) return res.status(200).json({ ok: true, sent: 0 })

  let tok: string
  try { tok = await accessToken(sa) } catch { return res.status(200).json({ ok: false, reason: 'oauth' }) }

  let sent = 0
  const gone: string[] = []
  await Promise.all(devices.map(async (d: { token: string; lang: string }) => {
    const text = pushText(n, d.lang)
    const r = await sendToToken(sa, d.token, tok, {
      ...text,
      data: { link: n.link || '', type: n.type, id: n.id },
      // Bir guruhdan bir turdagi xabarlar bir-birini almashtiradi
      tag: `${n.type}:${n.link || ''}`,
    }).catch(() => 'error' as const)
    if (r === 'ok') sent++
    else if (r === 'gone') gone.push(d.token)
  }))
  if (gone.length) await db.from('push_devices').delete().in('token', gone)

  return res.status(200).json({ ok: true, sent })
}
