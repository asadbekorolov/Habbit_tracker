import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://kiwrqzetpyobaemrsquq.supabase.co'
const SUPABASE_ANON_KEY = 'sb_publishable_-FM3LPMANMViaqDZ1IW2dw_vYOAJv1z'

// Capacitor WebView origins (the web build calls same-origin, no CORS needed).
const ALLOWED_ORIGINS = new Set(['https://localhost', 'http://localhost', 'capacitor://localhost'])

function setCors(req: any, res: any) {
  const origin = req.headers?.origin
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  }
}

function escapeHtml(s: unknown): string {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Faqat guruh sardori/co-admini, faqat tasdiqlangan log uchun va bitta log
// uchun bir marta. Xabar matni mijozdan emas — bazadagi log bo'yicha tuziladi.
export default async function handler(req: any, res: any) {
  setCors(req, res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).end()

  const { log_id } = req.body || {}
  if (!log_id || typeof log_id !== 'string') return res.status(400).json({ ok: false })

  const token = process.env.TELEGRAM_BOT_TOKEN || ''
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!token || !serviceKey) return res.status(200).json({ ok: false })

  const auth: string = req.headers?.authorization || ''
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!jwt) return res.status(401).json({ ok: false })

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  const { data: userData, error: userError } = await supabase.auth.getUser(jwt)
  if (userError || !userData?.user) return res.status(401).json({ ok: false })

  const admin = createClient(SUPABASE_URL, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: log } = await admin
    .from('group_habit_logs')
    .select('id, group_id, user_id, approval_status, completed, notified_at, group_habits(name), profiles!user_id(display_name, username)')
    .eq('id', log_id)
    .maybeSingle()
  if (!log || !log.completed || !['approved', 'auto'].includes(log.approval_status)) {
    return res.status(200).json({ ok: true, sent: 0 })
  }

  const { data: isAdmin } = await admin.rpc('is_group_admin', {
    p_group_id: log.group_id,
    p_uid: userData.user.id,
  })
  if (!isAdmin) return res.status(403).json({ ok: false })

  // Bir marta: notified_at faqat bo'sh bo'lsa yoziladi (parallel so'rovlar ham)
  const { data: claimed } = await admin
    .from('group_habit_logs')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', log.id)
    .is('notified_at', null)
    .select('id')
  if (!claimed || claimed.length === 0) return res.status(200).json({ ok: true, sent: 0 })

  // get_group_telegram_recipients 047 dan beri faqat service_role'ga ochiq
  // (chat ID'lar shaxsiy ma'lumot).
  const { data: recipients } = await admin.rpc('get_group_telegram_recipients', {
    p_group_id: log.group_id,
    p_exclude_user_id: log.user_id,
  })
  if (!recipients || recipients.length === 0) {
    return res.status(200).json({ ok: true, sent: 0 })
  }

  const profile: any = Array.isArray(log.profiles) ? log.profiles[0] : log.profiles
  const habit: any = Array.isArray(log.group_habits) ? log.group_habits[0] : log.group_habits
  const name = String(profile?.display_name || profile?.username || "A'zo").slice(0, 60)
  const habitName = String(habit?.name || '').slice(0, 80)
  const text = `✅ <b>${escapeHtml(name)}</b>\n<b>${escapeHtml(habitName)}</b> ni bajardi!`

  await Promise.allSettled(
    recipients.map((chatId: number) =>
      fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[{ text: "📋 Odatlarimni ko'rish", callback_data: 'refresh' }]],
          },
        }),
      }).catch(() => null)
    )
  )

  return res.status(200).json({ ok: true, sent: recipients.length })
}
