import { createClient } from '@supabase/supabase-js'
import { readServiceAccount, accessToken, resetAccessToken, sendToToken, type SendResult } from './_lib/fcm.js'
import { pushText } from './_lib/pushText.js'

const SUPABASE_URL = 'https://kiwrqzetpyobaemrsquq.supabase.co'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// G13 (075): bazadagi trigger (pg_net) yangi guruh bildirishnomasi id'sini
// yuboradi. Sir kalit kerak emas: bildirishnoma faqat bir marta (pushed_at),
// 10 daqiqa ichida va faqat 'group_%' turida yuboriladi — id'ni bilgan
// begona ham ortiqcha narsa yubora olmaydi. Qabul qiluvchi pushed_at /
// created_at / matnni o'zgartira olmaydi (089: faqat is_read).
//
// pg_net qayta urinmaydi, shuning uchun vaqtinchalik xato (429 / 5xx / 401)
// shu yerning o'zida bir marta qayta uriniladi. Xatolar Vercel jurnaliga
// yoziladi (token va matnsiz).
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
  const { data: n, error: claimErr } = await db
    .from('notifications')
    .update({ pushed_at: new Date().toISOString() })
    .eq('id', id)
    .is('pushed_at', null)
    .gte('created_at', since)
    .like('type', 'group_%')
    .select('id, user_id, title, body, type, link')
    .maybeSingle()
  if (claimErr) {
    console.error('push: claim failed', claimErr.code || claimErr.message)
    return res.status(200).json({ ok: false, reason: 'db' })
  }
  if (!n?.user_id) return res.status(200).json({ ok: true, sent: 0 })

  const { data: devices, error: devErr } = await db.from('push_devices').select('token, lang').eq('user_id', n.user_id)
  if (devErr) console.error('push: devices failed', devErr.code || devErr.message)
  if (!devices?.length) return res.status(200).json({ ok: true, sent: 0 })

  let tok: string
  try {
    tok = await accessToken(sa)
  } catch (e: any) {
    console.error('push: oauth failed', e?.message || e)
    return res.status(200).json({ ok: false, reason: 'oauth' })
  }

  type Device = { token: string; lang: string }
  const sendAll = (list: Device[], access: string) => Promise.all(list.map(async (d) => {
    const text = pushText(n, d.lang)
    const r: SendResult = await sendToToken(sa, d.token, access, {
      ...text,
      data: { link: n.link || '', type: n.type, id: n.id },
      // Bir guruhdan bir turdagi xabarlar bir-birini almashtiradi
      tag: `${n.type}:${n.link || ''}`,
    }).catch(() => 'retry' as const) // tarmoq xatosi yoki vaqt tugashi
    return { d, r }
  }))

  let results = await sendAll(devices as Device[], tok)
  const again = results.filter((x) => x.r === 'auth' || x.r === 'retry')
  if (again.length) {
    try {
      if (again.some((x) => x.r === 'auth')) { resetAccessToken(); tok = await accessToken(sa) }
      else await new Promise((r) => setTimeout(r, 400))
      const second = await sendAll(again.map((x) => x.d), tok)
      results = results.filter((x) => x.r !== 'auth' && x.r !== 'retry').concat(second)
    } catch (e: any) {
      console.error('push: retry failed', e?.message || e)
    }
  }

  const sent = results.filter((x) => x.r === 'ok').length
  const gone = results.filter((x) => x.r === 'gone').map((x) => x.d.token)
  const failed = results.length - sent - gone.length
  if (failed) console.error(`push: ${failed}/${results.length} failed`, n.type, results.filter((x) => x.r !== 'ok' && x.r !== 'gone').map((x) => x.r).join(','))
  if (gone.length) await db.from('push_devices').delete().in('token', gone)

  return res.status(200).json({ ok: true, sent })
}
