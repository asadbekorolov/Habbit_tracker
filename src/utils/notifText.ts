// Server ba'zi bildirishnomalarni tayyor o'zbekcha matn bilan yozadi
// (telegram_*, referral, feedback_*). ru/en foydalanuvchiga ham o'zbekcha
// chiqmasligi uchun matndan parametrlar ajratib, tarjima kaliti bilan
// qayta yig'iladi. Tanilmagan matn — o'zgarishsiz. Sof modul.

type T = (k: any) => string;
type N = { title: string; body: string; type: string };

/** {kalit} o'rniga qiymat (String.replace emas: ismdagi "$&" maxsus belgi bo'lib qolmasin) */
const fill = (text: string, key: string, value: string) => text.split(key).join(value);

export function localizeServerNotif(n: N, t: T): { title: string; body: string } | null {
  const body = n.body || '';
  switch (n.type) {
    case 'telegram_request': {
      const m = body.match(/^(.*?) siz bilan Telegramda/);
      return m ? { title: t('notif_tg_request_title'), body: fill(t('notif_tg_request'), '{name}', m[1]) } : null;
    }
    case 'telegram_approved': {
      const m = body.match(/^(.*?) endi (@\S+) orqali/);
      return m ? { title: t('notif_tg_approved_title'), body: fill(fill(t('notif_tg_approved'), '{name}', m[1]), '{tg}', m[2]) } : null;
    }
    case 'telegram_rejected':
      return { title: t('notif_tg_rejected_title'), body: t('notif_tg_rejected') };
    case 'feedback_reply':
      return { title: t('notif_feedback_reply_title'), body };
    case 'feedback_new':
      return { title: t('notif_feedback_new_title'), body };
    case 'referral': {
      const amount = body.match(/\+(\d+)/)?.[1] ?? '';
      if (/3 kun odat bajardi/.test(body)) return { title: t('notif_ref_paid_title'), body: fill(t('notif_ref_paid'), '{n}', amount) };
      if (/chegarasiga/.test(body)) return { title: t('notif_ref_title'), body: t('notif_ref_joined_cap') };
      if (/3 kun odat bajarsa/.test(body)) return { title: t('notif_ref_title'), body: fill(t('notif_ref_joined'), '{n}', amount) };
      if (amount) return { title: t('notif_ref_title'), body: fill(t('notif_ref_joined_paid'), '{n}', amount) };
      return null;
    }
    default:
      return null;
  }
}
