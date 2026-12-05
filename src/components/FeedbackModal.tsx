import { useState } from "react";
import { Send, Loader2, CheckCircle2, AlertTriangle, Bug, Sparkles, HelpCircle } from "lucide-react";
import { submitFeedback } from "../services/db";
import type { Profile } from "../services/supabase";
import { useLang } from "../store/LangContext";
import { Sheet, sheetBtn } from "./Sheet";

interface FeedbackModalProps {
  profile: Profile;
  onClose: () => void;
}

export function FeedbackModal({ profile, onClose }: FeedbackModalProps) {
  const { t } = useLang();
  const [content, setContent] = useState("");
  const [kind, setKind] = useState<"bug" | "suggestion" | "question">("suggestion");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit() {
    if (!content.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      await submitFeedback(profile.id, kind, content.trim());
      setSent(true);
      setTimeout(onClose, 1500);
    } catch (e: any) {
      setError(e?.message || t('feedback_error'));
    } finally {
      setSending(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('feedback_title')}
      description={t('feedback_subtitle')}
      footer={
        sent ? undefined : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={sending || !content.trim()}
            className={sheetBtn.primary}
          >
            {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            {sending ? t('feedback_sending') : t('feedback_submit')}
          </button>
        )
      }
    >
      {sent ? (
        <div className="flex flex-col items-center gap-2 py-8">
          <CheckCircle2 size={32} className="text-emerald-400" />
          <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t('feedback_sent')}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 mb-3" role="radiogroup" aria-label={t('fb_type_label')}>
            {([
              { id: "bug", label: t('fb_type_bug'), Icon: Bug, color: "#F87171" },
              { id: "suggestion", label: t('fb_type_suggestion'), Icon: Sparkles, color: "#FBBF24" },
              { id: "question", label: t('fb_type_question'), Icon: HelpCircle, color: "#38BDF8" },
            ] as const).map(({ id, label, Icon, color }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={kind === id}
                onClick={() => setKind(id)}
                className={`min-h-10 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${kind === id ? "bg-white/[0.08] border-white/[0.12] text-white" : "border-white/5 text-slate-400"}`}
              >
                <Icon size={13} style={{ color: kind === id ? color : undefined }} /> {label}
              </button>
            ))}
          </div>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t('feedback_ph')}
            rows={5}
            maxLength={1000}
            autoFocus
            className="w-full resize-none rounded-xl p-3.5 text-sm outline-none transition-all"
            style={{
              background: "rgba(255,255,255,0.04)",
              border: `1px solid rgba(255,255,255,0.07)`,
              color: "var(--foreground)",
              lineHeight: 1.7,
            }}
          />
          <p className="text-[10px] text-right mt-1 font-mono" style={{ color: "var(--muted-foreground)" }}>
            {content.length}/1000
          </p>
          {error && (
            <p className="text-xs mt-3 px-3 py-2 rounded-lg" style={{ background: "rgba(248,113,113,0.1)", color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}</p>
          )}
        </>
      )}
    </Sheet>
  );
}
