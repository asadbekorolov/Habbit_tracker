import { useState, useEffect, useRef, type KeyboardEvent } from "react";
import { useLang } from "../store/LangContext";
import { Bell as BellIcon, Check, Trash2, X, CheckCheck, Loader2, RefreshCw, Zap, MessageSquare, Users, UserPlus, Target, Flame, Lock, BellRing, Megaphone, XCircle, Trophy, Flag, Award, MessageCircle, ShieldAlert, HeartHandshake, School } from "lucide-react";
import { supabase } from "../services/supabase";
import { nativeNotificationService } from "../services/nativeNotificationService";
import type { Profile } from "../services/supabase";
import { respondTelegramRequest } from "../services/db";
import { toast } from "sonner";
import { useHaptics } from "../hooks/useHaptics";
import { ConfirmIconButton } from "./ConfirmIconButton";
import { Sheet } from "./Sheet";
import { cleanHabitName } from "./HabitIcon";
import { isBadgeKey } from "../utils/groupCompete";
import { realtimeTopic } from "../utils/realtimeTopic";
import { localizeServerNotif } from "../utils/notifText";
import { friendlyError } from "../utils/friendlyError";
import { pushAvailable } from "../services/pushService";

interface NotificationBellProps {
  profile: Profile;
  onNavigate?: (tab: string) => void;
  onUserClick?: (userId: string) => void;
}

interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

const TYPE_CONFIG: Record<string, { icon: any; color: string; bg: string }> = {
  telegram_request:      { icon: Zap, color: '#60A5FA', bg: 'rgba(96,165,250,0.15)' },
  telegram_approved:     { icon: Check, color: 'var(--color-emerald-400)', bg: 'rgb(var(--brand-light-rgb) / 0.12)' },
  telegram_request_done: { icon: CheckCheck, color: 'var(--color-emerald-400)', bg: 'rgb(var(--brand-light-rgb) / 0.12)' },
  telegram_rejected:     { icon: Lock, color: '#F87171', bg: 'rgba(248,113,113,0.13)' },
  feedback_reply:        { icon: MessageSquare, color: 'var(--color-emerald-400)', bg: 'rgb(var(--brand-light-rgb) / 0.12)' },
  feedback_new:          { icon: MessageSquare, color: '#FBBF24', bg: 'rgba(251,191,36,0.13)' },
  contact_request:       { icon: Users, color: '#60A5FA', bg: 'rgba(96,165,250,0.15)' },
  follow:                { icon: UserPlus, color: '#A78BFA', bg: 'rgba(167,139,250,0.13)' },
  group_approval:        { icon: Target, color: 'var(--color-emerald-400)', bg: 'rgb(var(--brand-light-rgb) / 0.12)' },
  streak_warning:        { icon: Flame, color: '#F59E0B', bg: 'rgba(245,158,11,0.13)' },
  group_nudge:           { icon: BellRing, color: '#FBBF24', bg: 'rgba(251,191,36,0.13)' },
  group_announcement:    { icon: Megaphone, color: '#FBBF24', bg: 'rgba(251,191,36,0.13)' },
  group_rejected:        { icon: XCircle, color: '#F87171', bg: 'rgba(248,113,113,0.13)' },
  group_challenge:       { icon: Flag, color: '#A78BFA', bg: 'rgba(167,139,250,0.13)' },
  group_challenge_goal:  { icon: Target, color: 'var(--color-emerald-400)', bg: 'rgb(var(--brand-light-rgb) / 0.12)' },
  group_challenge_done:  { icon: Trophy, color: '#FBBF24', bg: 'rgba(251,191,36,0.13)' },
  group_join_request:    { icon: UserPlus, color: '#38BDF8', bg: 'rgba(56,189,248,0.13)' },
  group_join_approved:   { icon: Check, color: 'var(--color-emerald-400)', bg: 'rgb(var(--brand-light-rgb) / 0.12)' },
  group_join_rejected:   { icon: XCircle, color: '#F87171', bg: 'rgba(248,113,113,0.13)' },
  group_badge:           { icon: Award, color: '#FBBF24', bg: 'rgba(251,191,36,0.13)' },
  group_comment:         { icon: MessageCircle, color: 'var(--color-emerald-400)', bg: 'rgb(var(--brand-light-rgb) / 0.12)' },
  group_comment_report:  { icon: ShieldAlert, color: '#F87171', bg: 'rgba(248,113,113,0.13)' },
  group_full:            { icon: Users, color: '#FB7185', bg: 'rgba(251,113,133,0.13)' },
  guardian_linked:       { icon: HeartHandshake, color: '#38BDF8', bg: 'rgba(56,189,248,0.13)' },
  school_class_joined:   { icon: School, color: '#38BDF8', bg: 'rgba(56,189,248,0.13)' },
};

function timeAgo(dateStr: string, t: (k: any) => string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t('notif_now');
  if (mins < 60) return `${mins}${t('notif_min')}`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}${t('notif_hour')}`;
  const days = Math.floor(hours / 24);
  return `${days}${t('notif_day')}`;
}

/** {kalit} o'rniga qiymat. String.replace emas: foydalanuvchi matnidagi "$&", "$$" maxsus belgi bo'lib qolmasin */
const fill = (text: string, key: string, value: string) => text.split(key).join(value);

// Guruh bildirishnomalari (067) serverda parametr bilan yoziladi: title — guruh
// nomi, body — ism / e'lon matni / odat nomi. Matn foydalanuvchi tilida yig'iladi.
function formatNotif(n: Pick<AppNotification, 'title' | 'body' | 'type'>, t: (k: any) => string): { title: string; body: string } {
  switch (n.type) {
    case 'group_nudge':
      return { title: n.title, body: fill(t('notif_group_nudge'), '{name}', n.body) };
    case 'group_announcement':
      return { title: n.title, body: fill(t('notif_group_announcement'), '{text}', n.body) };
    case 'group_rejected':
      return { title: n.title, body: fill(t('notif_group_rejected'), '{habit}', cleanHabitName(n.body)) };
    case 'group_challenge':
      return { title: n.title, body: fill(t('notif_group_challenge'), '{title}', n.body) };
    case 'group_challenge_goal':
      return { title: n.title, body: fill(t('notif_group_challenge_goal'), '{title}', n.body) };
    case 'group_challenge_done':
      return { title: n.title, body: fill(t('notif_group_challenge_done'), '{title}', n.body) };
    case 'group_join_request':
      return { title: n.title, body: fill(t('notif_group_join_request'), '{name}', n.body) };
    case 'group_join_approved':
      return { title: n.title, body: t('notif_group_join_approved') };
    case 'group_join_rejected':
      return { title: n.title, body: t('notif_group_join_rejected') };
    case 'group_badge':
      return { title: n.title, body: fill(t('notif_group_badge'), '{name}', isBadgeKey(n.body) ? t(`groups_badge_${n.body}`) : n.body) };
    case 'group_comment':
      return { title: n.title, body: fill(t('notif_group_comment'), '{name}', n.body) };
    case 'group_comment_report':
      return { title: n.title, body: fill(t('notif_group_comment_report'), '{name}', n.body) };
    case 'group_full':
      return { title: n.title, body: fill(t('notif_group_full'), '{n}', n.body) };
    case 'school_class_joined':
      return { title: n.title, body: fill(t('notif_school_class_joined'), '{name}', n.body) };
    case 'guardian_linked':
      return { title: t('family_title'), body: fill(t('notif_guardian_linked'), '{name}', n.body) };
    // 081: title bo'sh — yangi format (body'da faqat ism). Eskilari tayyor matn.
    case 'follow':
      return n.title ? { title: n.title, body: n.body } : { title: t('notif_follow_title'), body: fill(t('notif_follow'), '{name}', n.body) };
    case 'contact_request':
      return n.title ? { title: n.title, body: n.body } : { title: t('notif_contact_title'), body: fill(t('notif_contact_request'), '{name}', n.body) };
    default:
      return localizeServerNotif(n, t) ?? { title: n.title, body: n.body };
  }
}

let localSeq = 0;

/**
 * Ilova ochiq paytda kelgan bildirishnoma — telefon panelida ham ko'rinsin.
 * Guruh xabarlari uchun EMAS, agar push ishlasa: ularni FCM o'zi ko'rsatadi
 * (aks holda bitta xabar ikki marta chiqardi).
 */
function triggerNativeNotif(title: string, body: string, type: string, link: string | null) {
  if (type.startsWith('group_') && pushAvailable()) return;
  const important = ['telegram_request', 'follow', 'guardian_linked', 'school_class_joined'];
  const channelId = important.includes(type) || type.startsWith('group_') ? 'social' : 'habits';
  // Bir soniyada kelgan ikki xabar bir-birini almashtirmasin
  localSeq = (localSeq + 1) % 1000;
  const id = 1_000_000_000 + (Math.floor(Date.now() / 1000) % 800_000) * 1000 + localSeq;
  // Bosilganda: oddiy sahifa havolasi (profil:… kabi maxsuslari — Bosh sahifa)
  const target = link && !link.includes(':') ? link : '';
  nativeNotificationService.scheduleLocal(title, body, id, undefined, channelId, target);
}

/** Javob kutayotgan Telegram so'rovi — yagona javob berish joyi shu qator */
const isPendingTgRequest = (n: Pick<AppNotification, 'type' | 'link'>) =>
  n.type === 'telegram_request' && !!n.link?.startsWith('telegram_request:');

export function NotificationBell({ profile, onNavigate, onUserClick }: NotificationBellProps) {
  const { t } = useLang();
  const haptics = useHaptics();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [loadState, setLoadState] = useState<'loading' | 'ok' | 'error'>('loading');

  // Realtime ishlovchi til almashganda ham joriy tilda yozsin
  const tRef = useRef(t);
  tRef.current = t;

  // Kech kelgan javob yangi hisob ro'yxatini bosib ketmasin
  const loadSeq = useRef(0);
  // Ko'rilgan id'lar: realtime va yuklash bir xil qatorni ikki marta bermasin
  const seenIds = useRef(new Set<string>());

  useEffect(() => {
    seenIds.current = new Set();
    setNotifications([]);
    setLoadState('loading');
    fetchNotifications();
    const channel = supabase
      .channel(realtimeTopic('notif:' + profile.id))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` },
        (payload) => {
          const n = payload.new as AppNotification;
          // Qayta ulanishdagi yuklash bilan bir vaqtda kelsa — ikki marta qo'shilmaydi
          if (seenIds.current.has(n.id)) return;
          seenIds.current.add(n.id);
          setNotifications((prev) => (prev.some((x) => x.id === n.id) ? prev : [n, ...prev].slice(0, 50)));
          const f = formatNotif(n, tRef.current);
          triggerNativeNotif(f.title, f.body, n.type, n.link);
        }
      )
      // Ulanish tiklanganda — uzilish paytida kelganlar ham yuklanadi
      .subscribe((status) => { if (status === 'SUBSCRIBED') fetchNotifications(); });
    // Ilova fonda turganda realtime uziladi — qaytilganda ro'yxat yangilanadi
    const onVisible = () => { if (document.visibilityState === 'visible') fetchNotifications(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      loadSeq.current++;
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [profile.id]);

  async function fetchNotifications() {
    const seq = ++loadSeq.current;
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(30);
    if (seq !== loadSeq.current) return;
    if (error || !data) {
      // Oldin yuklangan ro'yxat bo'lsa — o'sha qoladi; bo'lmasa xato ko'rsatiladi
      setLoadState((prev) => (prev === 'ok' ? 'ok' : 'error'));
      return;
    }
    for (const n of data) seenIds.current.add(n.id);
    setNotifications(data);
    setLoadState('ok');
  }

  async function markAsRead(id: string, link: string | null) {
    // Yozilmasa (oflayn) — keyingi yuklashda yana "yangi" bo'lib chiqadi; bu yerda xalaqit bermaymiz
    supabase.from("notifications").update({ is_read: true }).eq("id", id).then(() => {}, () => {});
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n));
    if (link?.startsWith("profile:") && onUserClick) {
      onUserClick(link.replace("profile:", ""));
      setIsOpen(false);
    } else if (link && onNavigate && !link.includes(':')) {
      onNavigate(link);
      setIsOpen(false);
    }
  }

  async function markAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    const { error } = await supabase.from("notifications").update({ is_read: true }).eq("user_id", profile.id).eq("is_read", false);
    // Yozilmadi — haqiqiy holat qaytadi (aks holda hisoblagich keyingi ochilishda "tirilardi")
    if (error) fetchNotifications();
  }

  async function clearAll() {
    setActionError("");
    // Javob kutayotgan Telegram so'rovi qoladi: unga faqat shu qatordan javob beriladi,
    // o'chirilsa so'rovchi abadiy "kutilmoqda" holatida qolardi
    const { error } = await supabase.from("notifications").delete().eq("user_id", profile.id).neq("type", "telegram_request");
    if (error) { setActionError(friendlyError(error, t('err_loading'))); return; }
    const kept = notifications.filter((n) => n.type === 'telegram_request');
    setNotifications(kept);
    if (kept.length === 0) setIsOpen(false);
  }

  async function handleTgApprove(n: AppNotification) {
    if (!n.link?.startsWith("telegram_request:")) return;
    setActioningId(n.id);
    setActionError("");
    try {
      await respondTelegramRequest(n.link.replace("telegram_request:", ""), "approved");
      // Bajarilgan so'rov ro'yxatda qolmaydi — bazadan ham o'chiriladi
      supabase.from("notifications").delete().eq("id", n.id).then(() => {}, () => {});
      setNotifications((prev) => prev.filter((x) => x.id !== n.id));
      toast.success(t("notif_accepted"));
    } catch (e: any) { setActionError(friendlyError(e, t('err_loading'))); }
    finally { setActioningId(null); }
  }

  async function handleTgReject(n: AppNotification) {
    if (!n.link?.startsWith("telegram_request:")) return;
    setActioningId(n.id);
    setActionError("");
    try {
      await respondTelegramRequest(n.link.replace("telegram_request:", ""), "rejected");
      supabase.from("notifications").delete().eq("id", n.id).then(() => {}, () => {});
      setNotifications((prev) => prev.filter((x) => x.id !== n.id));
    } catch (e: any) { setActionError(friendlyError(e, t('err_loading'))); }
    finally { setActioningId(null); }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  // Oyna yopilganda (ko'rib chiqildi) — hammasi o'qilgan, qizil hisoblagich tozalanadi
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (wasOpenRef.current && !isOpen && notifications.some((n) => !n.is_read)) markAllRead();
    // Yangi ochilishda eski xato ko'rinmasin; ro'yxat yangilanadi
    if (!wasOpenRef.current && isOpen) { setActionError(""); fetchNotifications(); }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          haptics.impactLight();
          setIsOpen(!isOpen);
        }}
        className="relative flex items-center justify-center w-11 h-11 rounded-xl bg-slate-800/80 border border-slate-700/60 text-white transition-all duration-200 active:scale-95 cursor-pointer hover:bg-slate-700"
        aria-label={t('notif_title')}
      >
        <BellIcon size={18} />
        {unreadCount > 0 && (
          <span
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center text-[10px] font-bold bg-rose-500 text-white shadow-sm"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <Sheet
        open={isOpen}
        onClose={() => {
          haptics.impactLight();
          setIsOpen(false);
        }}
        title={
          <span className="flex items-center gap-2.5">
            {t('notif_title')}
            {unreadCount > 0 && (
              <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span className="font-mono">{unreadCount}</span> {t('notif_new')}
              </span>
            )}
          </span>
        }
        bodyClassName="px-5 pb-5 space-y-3"
      >
              {(unreadCount > 0 || notifications.length > 0) && (
                <div className="flex items-center justify-end gap-1.5">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.impactLight();
                        markAllRead();
                      }}
                      className="flex items-center justify-center w-11 h-11 rounded-xl bg-white/[0.05] hover:bg-white/[0.08] text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                      title={t('notif_mark_read')}
                      aria-label={t('notif_mark_read')}
                    >
                      <CheckCheck size={16} />
                    </button>
                  )}
                  {notifications.length > 0 && (
                    // Hammasi serverdan butunlay o'chadi — ikki bosqichli tasdiq
                    <ConfirmIconButton icon={Trash2} label={t('notif_clear')}
                      onConfirm={() => { haptics.impactLight(); clearAll(); }} />
                  )}
                </div>
              )}

              {actionError && (
                <p role="alert" className="text-xs px-1 py-1 shrink-0 text-rose-400 flex items-center gap-1">
                  <X size={12} /> {actionError}
                </p>
              )}

              {/* Notification Content List / Empty State */}
              <div className="space-y-2">
                {notifications.length === 0 && loadState === 'loading' ? (
                  <div className="py-10 flex justify-center" role="status" aria-label={t('loading')}>
                    <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
                  </div>
                ) : notifications.length === 0 && loadState === 'error' ? (
                  // Yuklanmadi — "bildirishnoma yo'q" deb ko'rsatmaymiz
                  <div className="px-4 py-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-slate-200">{t('err_loading')}</p>
                    <button
                      type="button"
                      onClick={() => { setLoadState('loading'); fetchNotifications(); }}
                      className="mx-auto min-h-11 px-4 rounded-xl border border-slate-700 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> {t('retry')}
                    </button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="px-4 py-10 text-center flex flex-col items-center justify-center space-y-3">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20 shadow-sm">
                      <BellIcon size={26} className="stroke-[2]" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white mb-1">
                        {t('prf_notif_empty_title')}
                      </p>
                      <p className="text-xs text-slate-400 max-w-[240px] mx-auto">
                        {t('prf_notif_empty_sub')}
                      </p>
                    </div>
                  </div>
                ) : (
                  notifications.map((n) => {
                    const cfg = TYPE_CONFIG[n.type] || { icon: BellIcon, color: '#94A3B8', bg: 'rgba(148,163,184,0.1)' };
                    const isTgReq = isPendingTgRequest(n);
                    const f = formatNotif(n, t);
                    const isTgDone = n.type === "telegram_request_done" || n.type === "telegram_approved";
                    const isActioning = actioningId === n.id;
                    const Icon = cfg.icon;

                    return (
                      <div
                        key={n.id}
                        className={`p-3 rounded-2xl transition-all border ${
                          n.is_read
                            ? "bg-slate-900/40 border-slate-800/60"
                            : "bg-slate-800/50 border-slate-700/60"
                        }`}
                      >
                        <div
                          className={!isTgReq ? "cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60" : ""}
                          {...(!isTgReq ? {
                            role: "button",
                            tabIndex: 0,
                            onClick: () => markAsRead(n.id, n.link),
                            onKeyDown: (e: KeyboardEvent) => {
                              if (e.key === "Enter" || e.key === " ") { e.preventDefault(); markAsRead(n.id, n.link); }
                            },
                          } : {})}
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm mt-0.5"
                              style={{ background: cfg.bg }}
                            >
                              <Icon size={17} style={{ color: cfg.color }} strokeWidth={2.2} />
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-white leading-snug truncate">
                                  {f.title}
                                </p>
                                <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">
                                  {timeAgo(n.created_at, t)}
                                </span>
                              </div>
                              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                                {f.body}
                              </p>
                            </div>

                            {!n.is_read && (
                              <div aria-label={t('notif_new')} className="w-2 h-2 rounded-full shrink-0 mt-1.5 bg-emerald-400 shadow-[0_0_8px_rgb(var(--brand-light-rgb)/0.6)]" />
                            )}
                          </div>

                          {isTgDone && (
                            <p className="text-[11px] mt-2 ml-12 font-semibold text-emerald-400 flex items-center gap-1">
                              <Check size={12} /> {t('notif_accepted')}
                            </p>
                          )}
                        </div>

                        {isTgReq && !isTgDone && (
                          <div className="flex gap-2 mt-3 ml-12">
                            <button
                              type="button"
                              onClick={() => {
                                haptics.impactLight();
                                handleTgApprove(n);
                              }}
                              disabled={isActioning}
                              className="flex-1 min-h-11 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 cursor-pointer disabled:opacity-50"
                            >
                              <Check size={13} /> {t('notif_accept')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                haptics.impactLight();
                                handleTgReject(n);
                              }}
                              disabled={isActioning}
                              className="flex-1 min-h-11 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 cursor-pointer disabled:opacity-50"
                            >
                              <X size={13} /> {t('notif_reject')}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
      </Sheet>
    </div>
  );
}
