import { useState } from "react";
import { BookOpen, Zap, Coins, Heart, ChevronDown, ChevronUp, HelpCircle } from "lucide-react";
import { Sheet, sheetBtn } from "../../../components/Sheet";
import { useLang } from "../../../store/LangContext";

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GuideModal({ isOpen, onClose }: GuideModalProps) {
  const { t } = useLang();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const faqs = [
    {
      icon: Zap,
      color: "#38BDF8",
      question: t("prf_guide_q_xp"),
      answer: t("prf_guide_a_xp"),
    },
    {
      icon: Coins,
      color: "#FBBF24",
      question: t("prf_guide_q_coins"),
      answer: t("prf_guide_a_coins"),
    },
    {
      icon: Heart,
      color: "#F43F5E",
      question: t("prf_guide_q_health"),
      answer: t("prf_guide_a_health"),
    },
    {
      icon: HelpCircle,
      color: "#10B981",
      question: t("prf_guide_q_streak"),
      answer: t("prf_guide_a_streak"),
    },
  ];

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={t("prf_guide_title")}
      description={t("prf_guide_sub")}
      icon={<BookOpen className="w-5 h-5 text-purple-400" />}
      tone="neutral"
      bodyClassName="px-5 pb-4 space-y-3"
      footer={
        <button type="button" onClick={onClose} className={sheetBtn.secondary}>
          {t("prf_got_it")}
        </button>
      }
    >
      {faqs.map((faq, idx) => {
        const isOpen = openFaqIndex === idx;
        const Icon = faq.icon;
        return (
          <div
            key={idx}
            className="rounded-2xl bg-slate-950/60 border border-slate-800 overflow-hidden transition-all"
          >
            <button
              type="button"
              onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
              aria-expanded={isOpen}
              className="w-full p-4 flex items-center justify-between gap-3 text-left transition-colors hover:bg-slate-800/30 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: `${faq.color}15`, border: `1px solid ${faq.color}30` }}
                >
                  <Icon size={16} style={{ color: faq.color }} />
                </div>
                <span className="text-xs font-bold text-slate-200 leading-snug">{faq.question}</span>
              </div>
              {isOpen ? <ChevronUp size={16} className="text-slate-400 shrink-0" /> : <ChevronDown size={16} className="text-slate-400 shrink-0" />}
            </button>

            {isOpen && (
              <div className="px-4 pb-4 pt-1 text-xs text-slate-400 leading-relaxed border-t border-slate-800/50">
                {faq.answer}
              </div>
            )}
          </div>
        );
      })}
    </Sheet>
  );
}
