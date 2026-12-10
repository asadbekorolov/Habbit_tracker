// Guruh ichidagi aloqa (G5): sardor e'loni, "bugun kim belgilamadi" + turtki,
// guruh lentasi reaksiyalar bilan. "Bugun" yorlig'ida ko'rsatiladi.
import { useState } from "react";
import { Megaphone, Pencil, X, BellRing, Check, Loader2, Flame, PartyPopper, BicepsFlexed, Activity, ChevronDown } from "lucide-react";
import type { GroupDetailState } from "../useGroupDetail";
import { publicName, nameInitials } from "../../../../utils/publicName";
import { cleanHabitName } from "../../../../components/HabitIcon";
import { REACTION_KINDS, type FeedEvent, type ReactionKind } from "../../../../utils/groupFeed";
import { shortDate } from "../../groupsShared";
import { useProofUrls } from "../useProofUrls";
import { ProofThumb } from "./ProofPhoto";
import { CommentToggle, CommentThread, StoredVoice } from "./CommentParts";

const REACTION_ICON: Record<ReactionKind, typeof Flame> = { fire: Flame, clap: PartyPopper, strong: BicepsFlexed };
const REACTION_LABEL = { fire: "groups_react_fire", clap: "groups_react_clap", strong: "groups_react_strong" } as const satisfies Record<ReactionKind, string>;

export function MemberAvatar({ p, size = 32 }: { p: any; size?: number }) {
  return (
    <div className="rounded-full flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden"
      style={{ width: size, height: size, background: p?.avatar_color || "var(--color-emerald-400)", color: "#0B0F17" }}>
      {p?.avatar_url ? <img src={p.avatar_url} alt="" style={{ width: size, height: size }} className="object-cover" /> : nameInitials(publicName(p))}
    </div>
  );
}

function dayLabel(s: GroupDetailState, date: string): string {
  if (date === s.today) return s.t('today');
  if (date === s.yesterday) return s.t('yesterday');
  return shortDate(s.lang, date);
}

/** ISO vaqt -> Toshkent "HH:MM" */
function tashkentTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  return new Date(ms + 5 * 3600_000).toISOString().slice(11, 16);
}

// ─── Sardor e'loni ─────────────────────────────────────────────
export function AnnouncementCard({ s }: { s: GroupDetailState }) {
  const { t, announcement, announcementAt, annVisible, hideAnnouncement, isAdmin, openAnnEdit } = s;
  if (!annVisible) return null;
  const date = announcementAt ? new Date(Date.parse(announcementAt) + 5 * 3600_000).toISOString().slice(0, 10) : null;

  return (
    <div className="card-surface p-3.5" style={{ background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.28)" }}>
      <div className="flex items-start gap-3">
        <Megaphone size={18} className="text-amber-400 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-medium" style={{ color: "var(--muted-foreground)" }}>
            {t('groups_ann_title')}{date ? ` · ${dayLabel(s, date)}` : ""}
          </p>
          <p className="text-sm mt-0.5 whitespace-pre-wrap break-words leading-relaxed" style={{ color: "var(--foreground)" }}>{announcement}</p>
        </div>
        {isAdmin ? (
          <button type="button" onClick={openAnnEdit} aria-label={t('edit')}
            className="w-10 h-10 -m-2 flex items-center justify-center rounded-xl shrink-0" style={{ color: "var(--muted-foreground)" }}>
            <Pencil size={14} />
          </button>
        ) : (
          <button type="button" onClick={hideAnnouncement} aria-label={t('groups_ann_hide')}
            className="w-10 h-10 -m-2 flex items-center justify-center rounded-xl shrink-0" style={{ color: "var(--muted-foreground)" }}>
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Bugun hali belgilamaganlar + turtki ──────────────────────
const WAITING_PREVIEW = 4;

export function WaitingCard({ s }: { s: GroupDetailState }) {
  const { t, waiting, nudged, nudgingId, handleNudge, profileById, habitsToday, members, onUserClick, isAdmin, nudgingAll, handleNudgeAll } = s;
  const [expanded, setExpanded] = useState(false);
  if (habitsToday.length === 0 || members.length < 2 || waiting.length === 0) return null;
  const shown = expanded ? waiting : waiting.slice(0, WAITING_PREVIEW);

  return (
    <div className="card-surface p-3.5">
      <div className="flex items-start gap-2.5 mb-2.5">
        <BellRing size={16} className="text-amber-400 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>
            {t('groups_waiting_title')} <span className="font-mono opacity-60">{waiting.length}</span>
          </p>
          <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t('groups_waiting_hint')}</p>
        </div>
      </div>
      {/* Sardor: bir bosishda hammaga (E3) */}
      {isAdmin && waiting.some((uid) => !nudged.has(uid)) && waiting.length > 1 && (
        <button type="button" onClick={handleNudgeAll} disabled={nudgingAll || !!nudgingId}
          className="mb-2.5 h-10 w-full rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-amber-400/15 text-amber-400 border border-amber-400/25 disabled:opacity-60">
          {nudgingAll ? <Loader2 size={13} className="animate-spin" /> : <BellRing size={13} />}
          {t('groups_nudge_all')}
        </button>
      )}
      <div className="flex flex-col gap-1.5">
        {shown.map((uid) => {
          const p = profileById[uid];
          const sent = nudged.has(uid);
          const busy = nudgingId === uid;
          return (
            <div key={uid} className="flex items-center gap-2.5">
              <button type="button" onClick={() => onUserClick?.(uid)} className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
                <MemberAvatar p={p} />
                <span className="text-sm truncate" style={{ color: "var(--foreground)" }}>{publicName(p)}</span>
              </button>
              <button type="button" onClick={() => handleNudge(uid)} disabled={sent || !!nudgingId}
                className={`h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 shrink-0 ${
                  sent ? "bg-white/[0.04] text-[var(--muted-foreground)]" : "bg-amber-400/10 text-amber-400 border border-amber-400/25"}`}>
                {busy ? <Loader2 size={13} className="animate-spin" /> : sent ? <Check size={13} /> : <BellRing size={13} />}
                {sent ? t('groups_nudged') : t('groups_nudge')}
              </button>
            </div>
          );
        })}
      </div>
      {waiting.length > WAITING_PREVIEW && (
        <button type="button" onClick={() => setExpanded(!expanded)}
          className="mt-2 h-9 w-full rounded-xl text-xs font-medium flex items-center justify-center gap-1 bg-white/[0.04]"
          style={{ color: "var(--muted-foreground)" }}>
          {expanded ? t('groups_show_less') : t('groups_show_all_n').replace('{n}', String(waiting.length))}
          <ChevronDown size={13} className={expanded ? "rotate-180" : ""} />
        </button>
      )}
    </div>
  );
}

// ─── Guruh lentasi ─────────────────────────────────────────────
function Reactions({ s, ev }: { s: GroupDetailState; ev: Extract<FeedEvent, { kind: "done" }> }) {
  const { t, reactions, handleReact, profile } = s;
  const own = ev.userId === profile.id;
  const byKind = reactions[ev.logId] || {};
  const kinds = own ? REACTION_KINDS.filter((k) => (byKind[k]?.length || 0) > 0) : REACTION_KINDS;
  return (
    <div className="flex items-center gap-1.5 mt-2 ml-[42px]">
      {kinds.map((k) => {
        const Icon = REACTION_ICON[k];
        const users = byKind[k] || [];
        const mine = users.includes(profile.id);
        const cls = `h-9 min-w-[44px] px-2.5 rounded-full text-xs flex items-center justify-center gap-1 border ${
          mine ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-400" : "bg-white/[0.04] border-white/[0.06] text-[var(--muted-foreground)]"}`;
        const body = (<><Icon size={14} />{users.length > 0 && <span className="font-mono">{users.length}</span>}</>);
        return own ? (
          <span key={k} className={cls} aria-label={t(REACTION_LABEL[k])}>{body}</span>
        ) : (
          <button key={k} type="button" onClick={() => handleReact(ev.logId, k)} aria-pressed={mine}
            aria-label={t(REACTION_LABEL[k])} title={t(REACTION_LABEL[k])} className={cls}>
            {body}
          </button>
        );
      })}
      <CommentToggle s={s} ev={ev} />
    </div>
  );
}

export function GroupFeed({ s }: { s: GroupDetailState }) {
  const { t, feed, feedLoaded, feedLimit, setFeedLimit, feedPage, profileById, profile, onUserClick } = s;
  const shown = feed.slice(0, feedLimit);
  const proofUrls = useProofUrls(shown.map((e) => (e.kind === "done" ? e.proofPath : null)));
  if (!feedLoaded) return null;

  const groups: { date: string; items: FeedEvent[] }[] = [];
  for (const ev of shown) {
    const last = groups[groups.length - 1];
    if (last && last.date === ev.date) last.items.push(ev);
    else groups.push({ date: ev.date, items: [ev] });
  }

  return (
    <div className="flex flex-col gap-2 mt-1">
      <div className="flex items-center gap-2 px-1">
        <Activity size={15} className="text-emerald-400" />
        <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t('groups_feed_title')}</p>
      </div>

      {feed.length === 0 ? (
        <div className="card-surface p-6 flex flex-col items-center gap-2">
          <Activity size={24} style={{ color: "var(--muted-foreground)" }} />
          <p className="text-sm text-center" style={{ color: "var(--muted-foreground)" }}>{t('groups_feed_empty')}</p>
        </div>
      ) : (
        groups.map((g) => (
          <div key={g.date} className="flex flex-col gap-1.5">
            <p className="text-[11px] font-medium px-1 mt-1" style={{ color: "var(--muted-foreground)" }}>{dayLabel(s, g.date)}</p>
            {g.items.map((ev) => {
              const p = profileById[ev.userId];
              const isMe = ev.userId === profile.id;
              const name = (
                <button type="button" onClick={() => onUserClick?.(ev.userId)} className="font-semibold hover:underline"
                  style={{ color: isMe ? "var(--color-emerald-400)" : "var(--foreground)" }}>
                  {publicName(p)}{isMe ? ` ${t('lb_you')}` : ""}
                </button>
              );
              if (ev.kind === "streak") {
                return (
                  <div key={ev.key} className="card-surface flex items-center gap-2.5 p-3"
                    style={{ background: "rgba(251,146,60,0.06)", border: "1px solid rgba(251,146,60,0.25)" }}>
                    <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 bg-orange-400/15">
                      <Flame size={16} className="text-orange-400" />
                    </div>
                    <p className="flex-1 min-w-0 text-sm" style={{ color: "var(--foreground)" }}>
                      {name} — {t('groups_feed_streak').replace('{n}', String(ev.streak))}
                    </p>
                  </div>
                );
              }
              return (
                <div key={ev.key} className="card-surface p-3">
                  <div className="flex items-center gap-2.5">
                    <MemberAvatar p={p} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate" style={{ color: "var(--foreground)" }}>
                        {name} <span style={{ color: "var(--muted-foreground)" }}>{t('groups_feed_did')}</span>
                      </p>
                      <p className="text-xs truncate" style={{ color: "var(--muted-foreground)" }}>{cleanHabitName(ev.habitName)}</p>
                    </div>
                    <span className="text-[11px] font-mono shrink-0" style={{ color: "var(--muted-foreground)" }}>{tashkentTime(ev.at)}</span>
                    {ev.proofPath && <ProofThumb path={ev.proofPath} url={proofUrls[ev.proofPath]} size={40} />}
                  </div>
                  {ev.voicePath && (
                    <div className="mt-2 ml-[42px]"><StoredVoice path={ev.voicePath} seconds={ev.voiceSeconds} t={t} compact /></div>
                  )}
                  <Reactions s={s} ev={ev} />
                  <CommentThread s={s} ev={ev} />
                </div>
              );
            })}
          </div>
        ))
      )}

      {feed.length > feedLimit && (
        <button type="button" onClick={() => setFeedLimit(feedLimit + feedPage)}
          className="h-10 rounded-xl text-xs font-medium bg-white/[0.04]" style={{ color: "var(--muted-foreground)" }}>
          {t('groups_feed_more')}
        </button>
      )}
    </div>
  );
}
