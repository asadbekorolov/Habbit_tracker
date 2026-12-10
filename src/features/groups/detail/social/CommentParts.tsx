// G12 — lentadagi izohlar (A7) va ovozli isbot (B7): pleyer, yozuvchi maydon.
import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, Loader2, Flag, Trash2, Undo2, EyeOff, Mic, Square, Play, Pause, RotateCw, X, AlertTriangle } from "lucide-react";
import type { GroupDetailState } from "../useGroupDetail";
import type { FeedEvent } from "../../../../utils/groupFeed";
import { formatVoiceTime, VOICE_MAX_SECONDS } from "../../../../utils/voiceProof";
import { publicName } from "../../../../utils/publicName";
import { useProofUrls } from "../useProofUrls";
import { COMMENT_MAX } from "../useGroupComments";
import type { VoiceRecorder } from "../useVoiceRecorder";
import { MemberAvatar } from "./SocialParts";

type DoneEvent = Extract<FeedEvent, { kind: "done" }>;

function tashkentTime(iso: string): string {
  try { return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" }); }
  catch { return ""; }
}

// ─── Ovoz pleyeri ──────────────────────────────────────────────
export function VoicePlayer({ url, seconds, t, compact = false }: { url?: string | null; seconds: number; t: (k: any) => string; compact?: boolean }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => () => { audio.current?.pause(); }, []);
  useEffect(() => { setFailed(false); setPlaying(false); setPos(0); }, [url]);

  function toggle() {
    if (!url) return;
    if (!audio.current) {
      const a = new Audio(url);
      a.ontimeupdate = () => setPos(a.currentTime);
      a.onended = () => { setPlaying(false); setPos(0); };
      a.onerror = () => { setFailed(true); setPlaying(false); };
      audio.current = a;
    }
    const a = audio.current;
    if (a.src !== url) { a.src = url; }
    if (playing) { a.pause(); setPlaying(false); }
    else { a.play().then(() => setPlaying(true)).catch(() => { setFailed(true); setPlaying(false); }); }
  }

  const total = Math.max(1, seconds || 1);
  const pct = Math.min(100, (pos / total) * 100);
  return (
    <div className={`flex items-center gap-2 rounded-full bg-white/[0.05] border border-white/[0.06] pr-3 ${compact ? "h-9" : "h-11"}`}>
      <button type="button" onClick={toggle} disabled={!url || failed} aria-label={playing ? t('groups_voice_pause') : t('groups_voice_play')}
        className={`${compact ? "w-9 h-9" : "w-11 h-11"} rounded-full flex items-center justify-center shrink-0 bg-emerald-400/15 text-emerald-400 disabled:opacity-50`}>
        {!url && !failed ? <Loader2 size={14} className="animate-spin" /> : playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      {failed ? (
        <span className="text-[11px] flex-1 min-w-0 truncate" style={{ color: "var(--muted-foreground)" }}>{t('groups_voice_expired')}</span>
      ) : (
        <div className="flex-1 min-w-[40px] h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${pct}%` }} />
        </div>
      )}
      <span className="text-[11px] font-mono shrink-0" style={{ color: "var(--muted-foreground)" }}>
        {formatVoiceTime(playing || pos > 0 ? pos : total)}
      </span>
    </div>
  );
}

/** Saqlangan yozuv (bucket yo'li) uchun pleyer */
export function StoredVoice({ path, seconds, t, compact }: { path: string; seconds: number | null; t: (k: any) => string; compact?: boolean }) {
  const urls = useProofUrls([path]);
  return <VoicePlayer url={urls[path]} seconds={seconds || 1} t={t} compact={compact} />;
}

// ─── Isbot oynasidagi yozuvchi ────────────────────────────────
export function VoiceProofField({ voice, required, t }: { voice: VoiceRecorder; required: boolean; t: (k: any) => string }) {
  const { status, elapsed, clip, error, start, stop, clear } = voice;
  const errKey = error === "unsupported" ? 'groups_voice_unsupported' : error === "denied" ? 'groups_voice_denied' : error === "failed" ? 'groups_voice_failed' : null;
  return (
    <div className="mb-3">
      <label className="text-xs font-medium mb-1.5 flex items-center gap-1.5" style={{ color: "var(--muted-foreground)" }}>
        <Mic size={12} /> {required ? t('groups_voice_label_required') : t('groups_voice_label_optional')}
      </label>
      {status === "ready" && clip ? (
        <div className="flex items-center gap-1.5">
          <div className="flex-1 min-w-0"><VoicePlayer url={clip.url} seconds={clip.seconds} t={t} /></div>
          <button type="button" onClick={start} aria-label={t('groups_voice_retake')} title={t('groups_voice_retake')}
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-white/[0.06]" style={{ color: "var(--foreground)" }}>
            <RotateCw size={15} />
          </button>
          <button type="button" onClick={clear} aria-label={t('delete')} title={t('delete')}
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-white/[0.06]" style={{ color: "var(--foreground)" }}>
            <X size={15} />
          </button>
        </div>
      ) : status === "recording" ? (
        <button type="button" onClick={stop} aria-label={t('groups_voice_stop')} title={t('groups_voice_stop')}
          className="w-full h-14 rounded-xl flex items-center gap-3 pl-4 pr-2.5 bg-rose-500/10 border border-rose-500/30 text-left">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
          <span className="flex-1 min-w-0 text-sm font-medium truncate" style={{ color: "var(--foreground)" }}>{t('groups_voice_recording')}</span>
          <span className="text-sm font-mono shrink-0" style={{ color: "var(--foreground)" }}>
            {formatVoiceTime(elapsed)}<span style={{ color: "var(--muted-foreground)" }}>/{formatVoiceTime(VOICE_MAX_SECONDS)}</span>
          </span>
          <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-rose-500 text-white">
            <Square size={13} fill="currentColor" />
          </span>
        </button>
      ) : (
        <button type="button" onClick={start}
          className={`w-full h-14 rounded-xl border border-dashed flex items-center justify-center gap-2 text-sm font-medium ${
            required ? "border-emerald-400/40 text-emerald-400 bg-emerald-400/5" : "border-white/15 bg-white/[0.03]"}`}
          style={required ? undefined : { color: "var(--muted-foreground)" }}>
          <Mic size={16} /> {t('groups_voice_record')}
          <span className="text-[11px] font-normal opacity-80">· {t('groups_voice_max').replace('{n}', String(VOICE_MAX_SECONDS))}</span>
        </button>
      )}
      {errKey && (
        <p className="text-[11px] mt-1.5" style={{ color: "var(--coral-red)" }}>
          <AlertTriangle size={11} className="inline-block shrink-0 align-[-2px] mr-1" />{t(errKey)}
        </p>
      )}
    </div>
  );
}

// ─── Izohlar ──────────────────────────────────────────────────
export function CommentToggle({ s, ev }: { s: GroupDetailState; ev: DoneEvent }) {
  const { t, commentsByLog, openThread, toggleThread } = s;
  const count = (commentsByLog[ev.logId] || []).filter((c) => !c.hidden).length;
  const open = openThread === ev.logId;
  return (
    <button type="button" onClick={() => toggleThread(ev.logId)} aria-expanded={open} aria-label={t('groups_comment_btn')} title={t('groups_comment_btn')}
      className={`ml-auto h-9 min-w-[44px] px-2.5 rounded-full text-xs flex items-center justify-center gap-1 border ${
        open ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-400" : "bg-white/[0.04] border-white/[0.06] text-[var(--muted-foreground)]"}`}>
      <MessageCircle size={14} />
      {count > 0 && <span className="font-mono">{count}</span>}
    </button>
  );
}

export function CommentThread({ s, ev }: { s: GroupDetailState; ev: DoneEvent }) {
  const { t, commentsByLog, openThread, draft, setDraft, sending, sendComment, busyComment, removeComment, reportComment, restoreComment,
    profileById, profile, isAdmin, onUserClick, commentsError, reloadComments } = s;
  if (openThread !== ev.logId) return null;
  const list = commentsByLog[ev.logId] || [];

  return (
    <div className="mt-2 ml-[42px] flex flex-col gap-1.5">
      {commentsError && list.length === 0 ? (
        <button type="button" onClick={reloadComments} className="self-start min-h-9 flex items-center gap-1.5 text-[11px]" style={{ color: "var(--coral-red)" }}>
          <RotateCw size={12} className="shrink-0" /> {t('groups_comments_load_failed')}
        </button>
      ) : list.length === 0 && (
        <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t('groups_comments_empty')} · {t('groups_comment_rule')}</p>
      )}
      {list.map((c) => {
        const p = profileById[c.user_id];
        const mine = c.user_id === profile.id;
        const busy = busyComment === c.id;
        return (
          <div key={c.id} className={`flex items-start gap-2 p-2 rounded-xl bg-white/[0.03] ${c.hidden ? "opacity-60" : ""}`}>
            <MemberAvatar p={p} size={24} />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] flex items-center gap-1.5 min-w-0">
                <button type="button" onClick={() => onUserClick?.(c.user_id)} className="font-semibold truncate hover:underline"
                  style={{ color: mine ? "var(--color-emerald-400)" : "var(--foreground)" }}>{publicName(p)}</button>
                <span className="font-mono shrink-0" style={{ color: "var(--muted-foreground)" }}>{tashkentTime(c.created_at)}</span>
              </p>
              <p className="text-xs leading-snug break-words" style={{ color: "var(--foreground)" }}>{c.body}</p>
              {c.hidden && (
                <p className="text-[10px] mt-0.5 flex items-center gap-1" style={{ color: "#FBBF24" }}>
                  <EyeOff size={10} className="shrink-0" /> {t('groups_comment_hidden')}
                </p>
              )}
            </div>
            <div className="flex shrink-0 -mr-1">
              {busy ? (
                <span className="w-9 h-9 flex items-center justify-center"><Loader2 size={13} className="animate-spin" style={{ color: "var(--muted-foreground)" }} /></span>
              ) : (
                <>
                  {c.hidden && isAdmin && (
                    <button type="button" onClick={() => restoreComment(c)} aria-label={t('groups_comment_restore')} title={t('groups_comment_restore')}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-emerald-400"><Undo2 size={13} /></button>
                  )}
                  {!mine && !c.hidden && (
                    <button type="button" onClick={() => reportComment(c)} aria-label={t('groups_comment_report')} title={t('groups_comment_report')}
                      className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ color: "var(--muted-foreground)" }}><Flag size={13} /></button>
                  )}
                  {(mine || isAdmin) && (
                    <button type="button" onClick={() => removeComment(c)} aria-label={t('delete')} title={t('delete')}
                      className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ color: "var(--muted-foreground)" }}><Trash2 size={13} /></button>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}
      <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); sendComment(ev.logId); }}>
        <div className="flex-1 min-w-0 relative">
          <input value={draft} onChange={(e) => setDraft(e.target.value.slice(0, COMMENT_MAX))} maxLength={COMMENT_MAX}
            placeholder={t('groups_comment_ph')} aria-label={t('groups_comment_ph')}
            className="w-full h-10 rounded-xl pl-3 pr-12 text-xs bg-white/[0.05] border border-white/[0.08] outline-none focus:border-emerald-400/40"
            style={{ color: "var(--foreground)" }} />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono pointer-events-none" style={{ color: "var(--muted-foreground)" }}>
            {COMMENT_MAX - draft.length}
          </span>
        </div>
        <button type="submit" disabled={sending || !draft.trim()} aria-label={t('groups_comment_send')} title={t('groups_comment_send')}
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-emerald-400/15 text-emerald-400 disabled:opacity-40">
          {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
        </button>
      </form>
    </div>
  );
}
