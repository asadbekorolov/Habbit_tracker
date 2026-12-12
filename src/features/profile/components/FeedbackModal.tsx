import React, { useId, useState } from "react";
import { Send, Loader2, CheckCircle2, Bug, Sparkles, HelpCircle } from "lucide-react";
import { submitFeedback } from "../../../services/db";
import type { Profile } from "../../../services/supabase";
import { useLang } from "../../../store/LangContext";
import { useHaptics } from "../../../hooks/useHaptics";
import { Sheet, sheetBtn } from "../../../components/Sheet";
import { friendlyError } from "../../../utils/friendlyError";

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: Profile;
}

export type FeedbackType = "bug" | "suggestion" | "question";

export function FeedbackModal({ isOpen, onClose, profile }: FeedbackModalProps) {
  const { t } = useLang();
  const { notificationSuccess, impactLight } = useHaptics();
  const formId = useId();

  const [feedbackType, setFeedbackType] = useState<FeedbackType>("suggestion");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!message.trim() || sending) return;
    setSending(true);
    setError("");

    try {
      await submitFeedback(profile.id, feedbackType, message.trim());
      await notificationSuccess();
      setSent(true);
      setTimeout(() => {
        setSent(false);
        setMessage("");
        onClose();
      }, 1500);
    } catch (e: any) {
      setError(String(e?.message || "").includes("feedback_rate_limited") ? t("feedback_rate_limited") : friendlyError(e, t("feedback_error")));
    } finally {
      setSending(false);
    }
  }

  const typeOptions: { id: FeedbackType; label: string; icon: React.ElementType; color: string }[] = [
    { id: "bug", label: t("fb_type_bug"), icon: Bug, color: "#F87171" },
    { id: "suggestion", label: t("fb_type_suggestion"), icon: Sparkles, color: "#FBBF24" },
    { id: "question", label: t("fb_type_question"), icon: HelpCircle, color: "#38BDF8" },
  ];

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={t("fb_modal_title")}
      description={t("fb_modal_sub")}
      footer={sent ? undefined : (
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className={sheetBtn.secondary}>
            {t("tp_cancel")}
          </button>
          <button
            type="submit"
            form={formId}
            disabled={sending || !message.trim()}
            className={sheetBtn.primary}
          >
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            <span>{sending ? t("feedback_sending") : t("feedback_submit")}</span>
          </button>
        </div>
      )}
    >
      {sent ? (
        <div className="flex flex-col items-center justify-center py-8 gap-3 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-lg">
            <CheckCircle2 size={28} />
          </div>
          <div>
            <p className="text-sm font-bold text-white">{t("fb_sent_title")}</p>
            <p className="text-xs text-slate-400 mt-1">{t("fb_sent_sub")}</p>
          </div>
        </div>
      ) : (
        <form id={formId} onSubmit={handleSubmit} className="space-y-4">
          {/* Segmented Selector for Type */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              {t("fb_type_label")}
            </label>
            <div className="grid grid-cols-3 gap-2 bg-slate-950/60 p-1.5 rounded-2xl border border-slate-800">
              {typeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = feedbackType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      impactLight();
                      setFeedbackType(opt.id);
                    }}
                    className={`min-h-10 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? "bg-slate-800 text-white shadow-md border border-slate-700"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Icon size={14} style={{ color: active ? opt.color : undefined }} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Message Textarea */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                {t("fb_msg_label")}
              </label>
              <span className="text-[10px] font-mono text-slate-500">
                {message.length}/500
              </span>
            </div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, 500))}
              placeholder={
                feedbackType === "bug"
                  ? t("fb_ph_bug")
                  : feedbackType === "suggestion"
                  ? t("fb_ph_suggestion")
                  : t("fb_ph_question")
              }
              rows={4}
              maxLength={500}
              className="w-full rounded-2xl bg-slate-950/60 border border-slate-800 focus:border-emerald-500/50 p-3.5 text-sm text-slate-200 outline-none resize-none transition-all placeholder:text-slate-600"
            />
          </div>

          {error && (
            <p className="text-xs px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
              {error}
            </p>
          )}
        </form>
      )}
    </Sheet>
  );
}
