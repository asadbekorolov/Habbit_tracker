// Push matnlari (G13) — ilovadagi NotificationBell bilan bir xil shablonlar.
// Matnlar src/i18n'dan nusxa; tests/pushText.test.ts ular mosligini tekshiradi
// (i18n o'zgarsa — test yiqiladi va shu yer yangilanadi).

export type PushLang = 'uz' | 'ru' | 'en'

export const PUSH_TEXT = {
  "uz": {
    "notif_group_nudge": "{name} sizga turtki berdi — bugungi odatlarni belgilashni unutmang",
    "notif_group_announcement": "Yangi e'lon: {text}",
    "notif_group_rejected": "«{habit}» belgingiz rad etildi — sababini guruhda ko'ring",
    "notif_group_challenge": "Yangi musobaqa: {title}",
    "notif_group_challenge_goal": "Maqsadga yetildi: {title}",
    "notif_group_challenge_done": "Musobaqa yakunlandi: {title} — natijani ko'ring",
    "notif_group_join_request": "{name} guruhga qo'shilmoqchi",
    "notif_group_join_approved": "So'rovingiz qabul qilindi — endi guruh a'zosisiz",
    "notif_group_join_rejected": "Qo'shilish so'rovingiz rad etildi",
    "notif_group_badge": "Guruh yangi nishon oldi: {name}",
    "notif_group_comment": "{name} bajarilishingizga izoh qoldirdi",
    "notif_group_comment_report": "{name} izohiga shikoyat qilindi",
    "notif_group_full": "Guruh to'ldi ({n} a'zo) — kimdir qo'shila olmadi. Star bilan 200 tagacha",
    "groups_badge_together_30": "Birga 30 kun",
    "groups_badge_together_100": "Birga 100 kun",
    "groups_badge_together_365": "Birga bir yil",
    "groups_badge_total_100": "100 ta bajarilish",
    "groups_badge_total_1000": "1000 ta bajarilish",
    "groups_badge_total_10000": "10 000 ta bajarilish",
    "groups_badge_perfect_week": "Mukammal hafta",
    "notif_follow_title": "Yangi kuzatuvchi",
    "notif_follow": "{name} sizni kuzatishni boshladi",
    "notif_contact_title": "Telegram aloqa so'rovi",
    "notif_contact_request": "{name} siz bilan Telegramda aloqa o'rnatmoqchi"
  },
  "ru": {
    "notif_group_nudge": "{name} напоминает: отметьте сегодняшние привычки",
    "notif_group_announcement": "Новое объявление: {text}",
    "notif_group_rejected": "Отметка «{habit}» отклонена — причина в группе",
    "notif_group_challenge": "Новый челлендж: {title}",
    "notif_group_challenge_goal": "Цель достигнута: {title}",
    "notif_group_challenge_done": "Челлендж завершён: {title} — посмотрите итоги",
    "notif_group_join_request": "{name} хочет вступить в группу",
    "notif_group_join_approved": "Заявка принята — вы теперь в группе",
    "notif_group_join_rejected": "Заявка на вступление отклонена",
    "notif_group_badge": "Группа получила награду: {name}",
    "notif_group_comment": "{name} прокомментировал(а) ваше выполнение",
    "notif_group_comment_report": "Пожаловались на комментарий: {name}",
    "notif_group_full": "Группа заполнена ({n} участников) — кто-то не смог вступить. Со Star — до 200",
    "groups_badge_together_30": "30 дней вместе",
    "groups_badge_together_100": "100 дней вместе",
    "groups_badge_together_365": "Год вместе",
    "groups_badge_total_100": "100 выполнений",
    "groups_badge_total_1000": "1000 выполнений",
    "groups_badge_total_10000": "10 000 выполнений",
    "groups_badge_perfect_week": "Идеальная неделя",
    "notif_follow_title": "Новый подписчик",
    "notif_follow": "{name} подписался(-ась) на вас",
    "notif_contact_title": "Запрос контакта в Telegram",
    "notif_contact_request": "{name} хочет связаться с вами в Telegram"
  },
  "en": {
    "notif_group_nudge": "{name} nudged you — don't forget today's habits",
    "notif_group_announcement": "New announcement: {text}",
    "notif_group_rejected": "Your «{habit}» check-in was rejected — see why in the group",
    "notif_group_challenge": "New challenge: {title}",
    "notif_group_challenge_goal": "Goal reached: {title}",
    "notif_group_challenge_done": "Challenge finished: {title} — see the results",
    "notif_group_join_request": "{name} wants to join the group",
    "notif_group_join_approved": "Your request was accepted — you're in the group",
    "notif_group_join_rejected": "Your join request was declined",
    "notif_group_badge": "The group earned a badge: {name}",
    "notif_group_comment": "{name} commented on your completion",
    "notif_group_comment_report": "A comment by {name} was reported",
    "notif_group_full": "The group is full ({n} members) — someone couldn't join. Up to 200 with Star",
    "groups_badge_together_30": "30 days together",
    "groups_badge_together_100": "100 days together",
    "groups_badge_together_365": "A year together",
    "groups_badge_total_100": "100 completions",
    "groups_badge_total_1000": "1,000 completions",
    "groups_badge_total_10000": "10,000 completions",
    "groups_badge_perfect_week": "Perfect week",
    "notif_follow_title": "New follower",
    "notif_follow": "{name} started following you",
    "notif_contact_title": "Telegram contact request",
    "notif_contact_request": "{name} wants to connect with you on Telegram"
  }
} as const

type Key = keyof typeof PUSH_TEXT.uz

const BODY: Record<string, { key: Key; param?: string }> = {
  group_nudge: { key: 'notif_group_nudge', param: 'name' },
  group_announcement: { key: 'notif_group_announcement', param: 'text' },
  group_rejected: { key: 'notif_group_rejected', param: 'habit' },
  group_challenge: { key: 'notif_group_challenge', param: 'title' },
  group_challenge_goal: { key: 'notif_group_challenge_goal', param: 'title' },
  group_challenge_done: { key: 'notif_group_challenge_done', param: 'title' },
  group_join_request: { key: 'notif_group_join_request', param: 'name' },
  group_join_approved: { key: 'notif_group_join_approved' },
  group_join_rejected: { key: 'notif_group_join_rejected' },
  group_badge: { key: 'notif_group_badge', param: 'name' },
  group_comment: { key: 'notif_group_comment', param: 'name' },
  group_comment_report: { key: 'notif_group_comment_report', param: 'name' },
  group_full: { key: 'notif_group_full', param: 'n' },
  follow: { key: 'notif_follow', param: 'name' },
  contact_request: { key: 'notif_contact_request', param: 'name' },
}

// 081: obuna va aloqa so'rovida title bo'sh — sarlavha ham tarjima qilinadi
const TITLE: Record<string, Key> = {
  follow: 'notif_follow_title',
  contact_request: 'notif_contact_title',
}

/** Odat nomi boshidagi emojini olib tashlash (ilovadagidek) */
function cleanName(s: string): string {
  return s.replace(/^[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\s]+/u, '').trim()
}

/** Boshqaruv va yo'nalish belgilari (matnni teskari ko'rsatish) — bo'sh joyga */
function tidy(s: string): string {
  return s.replace(/[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]+/g, ' ').trim()
}

function clip(s: string, n: number): string {
  if (s.length <= n) return s
  let cut = s.slice(0, n - 1)
  // Emojini o'rtasidan kesmaslik (yarim juftlik FCM'da xato beradi)
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1)
  return cut + '…'
}

/** Bildirishnoma qatoridan push sarlavha va matni */
export function pushText(n: { type: string; title: string; body: string }, lang: string): { title: string; body: string } {
  const l: PushLang = lang === 'ru' || lang === 'en' ? lang : 'uz'
  const dict = PUSH_TEXT[l] as Record<string, string>
  // Eski format (tayyor matn, title to'la) — o'zgarishsiz
  const legacy = !!TITLE[n.type] && !!n.title
  const spec = legacy ? undefined : BODY[n.type]
  let body = n.body || ''
  if (spec) {
    let value = body
    if (n.type === 'group_badge') value = dict[`groups_badge_${body}`] || body
    if (n.type === 'group_rejected') value = cleanName(body)
    // Funksiya bilan almashtirish: foydalanuvchi matnidagi "$&", "$$" maxsus belgi emas
    body = spec.param ? dict[spec.key].replace(`{${spec.param}}`, () => value) : dict[spec.key]
  }
  const title = !legacy && TITLE[n.type] ? dict[TITLE[n.type]] : n.title
  return { title: clip(tidy(title || '') || 'IDROK', 80), body: clip(tidy(body), 240) }
}
