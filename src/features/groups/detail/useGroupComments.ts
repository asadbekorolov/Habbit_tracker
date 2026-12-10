// G12 — lentadagi bajarilishlarga qisqa izohlar (A7): yuborish, o'chirish,
// shikoyat, sardor qaytarishi. Realtime: yangi izoh ochiq lentada darhol.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../../../services/supabase";
import {
  getGroupComments, addGroupComment, deleteGroupComment, reportGroupComment, restoreGroupComment, type GroupComment,
} from "../../../services/db";
import type { FeedEvent } from "../../../utils/groupFeed";
import { realtimeTopic } from "../../../utils/realtimeTopic";

export const COMMENT_MAX = 140;

export function useGroupComments(opts: {
  group: any;
  feed: FeedEvent[];
  t: (k: any) => string;
  errText: (e: any) => string;
}) {
  const { group, feed, t, errText } = opts;
  const logIds = useMemo(() => feed.filter((e) => e.kind === "done").map((e) => (e as any).logId as string), [feed]);
  const key = logIds.join(",");
  const [comments, setComments] = useState<GroupComment[]>([]);
  const [openThread, setOpenThread] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [busyComment, setBusyComment] = useState<string | null>(null);
  const idsRef = useRef<string[]>(logIds);
  idsRef.current = logIds;

  const [commentsError, setCommentsError] = useState(false);
  const req = useRef(0);
  const reload = useCallback(() => {
    const my = ++req.current;
    getGroupComments(group.id, idsRef.current)
      .then((rows) => { if (my === req.current) { setComments(rows); setCommentsError(false); } })
      .catch(() => { if (my === req.current) setCommentsError(true); });
  }, [group.id]);
  useEffect(() => { reload(); }, [reload, key]);

  // Realtime: guruh izohlari o'zgarsa — qayta yuklash (RLS yashiringanlarni o'zi filtrlaydi)
  useEffect(() => {
    const ch = supabase
      .channel(realtimeTopic('group-comments:' + group.id))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_log_comments', filter: `group_id=eq.${group.id}` }, () => reload())
      // O'chirish hodisalari filtrlanmaydi (faqat id keladi) — o'zimizdagini olib tashlaymiz
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'group_log_comments' }, (payload: any) => {
        const gone = payload?.old?.id;
        if (gone) setComments((prev) => (prev.some((c) => c.id === gone) ? prev.filter((c) => c.id !== gone) : prev));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [group.id, reload]);

  const commentsByLog = useMemo(() => {
    const m: Record<string, GroupComment[]> = {};
    for (const c of comments) (m[c.log_id] ||= []).push(c);
    return m;
  }, [comments]);

  function toggleThread(logId: string) {
    setOpenThread((cur) => (cur === logId ? null : logId));
    setDraft("");
  }

  async function sendComment(logId: string) {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const c = await addGroupComment(logId, body.slice(0, COMMENT_MAX));
      setComments((prev) => (prev.some((x) => x.id === c.id) ? prev : [...prev, c]));
      setDraft("");
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setSending(false);
    }
  }

  async function removeComment(c: GroupComment) {
    if (busyComment) return;
    setBusyComment(c.id);
    try {
      await deleteGroupComment(c.id);
      setComments((prev) => prev.filter((x) => x.id !== c.id));
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusyComment(null);
    }
  }

  async function reportComment(c: GroupComment) {
    if (busyComment) return;
    setBusyComment(c.id);
    try {
      const hidden = await reportGroupComment(c.id);
      toast.success(hidden ? t('groups_comment_hidden_toast') : t('groups_comment_reported'));
      reload();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusyComment(null);
    }
  }

  async function restoreComment(c: GroupComment) {
    if (busyComment) return;
    setBusyComment(c.id);
    try {
      await restoreGroupComment(c.id);
      setComments((prev) => prev.map((x) => (x.id === c.id ? { ...x, hidden: false } : x)));
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusyComment(null);
    }
  }

  return {
    commentsByLog, commentsError, reloadComments: reload, openThread, toggleThread, draft, setDraft, sending, busyComment,
    sendComment, removeComment, reportComment, restoreComment,
  };
}
