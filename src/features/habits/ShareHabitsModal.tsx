// "Odatlarni ulashish": tanlangan odatlardan to'plam (059) yaratadi. Bitta
// "Ulashish" tugmasi: ilovada .idrok fayl tizimning ulashish oynasi orqali
// yuboriladi (Telegram yoki boshqasi — foydalanuvchi tanlaydi), qabul
// qiluvchi faylni bosganda to'plam darhol IDROK'da ochiladi. Vebda (yoki
// fayl yuborilmasa) — havola ulashiladi.
// Maxfiylik: salbiy (cheklov) odatlar sukut bo'yicha belgilanmagan.
import { useMemo, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import { Share2, Check, Loader2, AlertTriangle, ShieldAlert, Link2, Package } from "lucide-react";
import { useLang } from "../../store/LangContext";
import { useProfile } from "../../store/UserContext";
import { Sheet, sheetBtn } from "../../components/Sheet";
import { useReferralInfoQuery } from "../../hooks/queries";
import { createHabitPack } from "../../services/db";
import { HabitIcon, cleanHabitName } from "../../components/HabitIcon";
import { defaultPackSelection, packLink } from "../../utils/habitPack";
import { shareLink, shareTextFile } from "../../utils/share";
import { buildPackFile, packFileName } from "../../utils/incomingLink";
import type { Habit } from "../../services/supabase";

const MAX_ITEMS = 30;

interface ShareHabitsModalProps {
  isOpen: boolean;
  onClose: () => void;
  habits: Habit[];
}

export function ShareHabitsModal({ isOpen, onClose, habits }: ShareHabitsModalProps) {
  const { t } = useLang();
  const profile = useProfile();
  const { data: refInfo } = useReferralInfoQuery(profile.id);
  const [title, setTitle] = useState(() => t("pack_default_title"));
  const [selected, setSelected] = useState<Set<string>>(() => defaultPackSelection(habits));
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ code: string; count: number; title: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const isNative = Capacitor.isNativePlatform();

  // Ro'yxatdagi tartibda (salbiylar oxirida emas — foydalanuvchi ko'rgan tartib)
  const ordered = useMemo(() => habits.filter((h) => h.is_active !== false), [habits]);
  const selectedIds = ordered.filter((h) => selected.has(h.id)).map((h) => h.id);

  const link = result ? packLink(result.code, refInfo?.code) : "";
  const shareText = result
    ? t("pack_share_text").replace("{title}", result.title).replace("{n}", String(result.count))
    : "";

  function toggle(id: string) {
    setError("");
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_ITEMS) next.add(id);
      return next;
    });
  }

  async function handleCreate() {
    if (creating) return;
    const clean = title.trim();
    if (!clean) { setError(t("svc_pack_invalid_title")); return; }
    if (selectedIds.length === 0) { setError(t("svc_pack_no_habits")); return; }
    setCreating(true);
    setError("");
    try {
      const r = await createHabitPack(clean, selectedIds);
      setResult({ ...r, title: clean });
    } catch (e: any) {
      setError(e?.message || t("svc_pack_create_error"));
    } finally {
      setCreating(false);
    }
  }

  async function handleShare() {
    if (!result || sharing) return;
    setSharing(true);
    try {
      if (isNative) {
        const content = buildPackFile({ code: result.code, title: result.title, ref: refInfo?.code ?? null, url: link });
        const r = await shareTextFile(content, {
          fileName: packFileName(result.title),
          title: t("pack_share_title"),
          text: `${shareText}
${link}`,
        });
        if (r !== "failed") return;
      }
      // Veb yoki fayl yuborilmadi — havola bilan
      const r = await shareLink({ title: t("pack_share_title"), text: shareText, url: link });
      if (r === "copied") toast.success(t("ref_link_copied"));
      else if (r === "failed") toast.error(t("ref_copy_failed"));
    } finally {
      setSharing(false);
    }
  }

  const footer = result ? undefined : (
    <div className="space-y-2">
      {error && (
        <p className="text-xs px-3 py-2 rounded-lg bg-rose-500/10 text-rose-300 flex items-center gap-1.5">
          <AlertTriangle size={12} className="shrink-0" />{error}
        </p>
      )}
      <button
        type="button"
        onClick={handleCreate}
        disabled={creating || selectedIds.length === 0}
        className={sheetBtn.primary}
      >
        {creating ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />}
        {t("pack_create_link")}
      </button>
    </div>
  );

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={t("pack_share_modal_title")}
      icon={<Share2 className="w-5 h-5" />}
      dismissible={!creating}
      footer={footer}
      bodyClassName={result ? "px-5 pb-5 space-y-4" : "px-5 pb-3"}
    >
      {result ? (
        <>
          <div className="rounded-3xl p-4 bg-emerald-500/[0.06] border border-emerald-500/25 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Package size={15} className="text-emerald-400" />
              <span className="truncate">{result.title}</span>
              <span className="text-[11px] text-emerald-300 ml-auto shrink-0"><span className="font-mono">{result.count}</span> {t("pack_habits_count")}</span>
            </div>
            <div className="flex items-center gap-2 rounded-2xl px-3 py-2.5 bg-black/30 border border-white/[0.06]">
              <Link2 size={14} className="text-slate-500 shrink-0" />
              <span className="font-mono text-[11px] text-slate-200 truncate flex-1 select-all">{link.replace(/^https:\/\//, "")}</span>
            </div>
            <div className="text-[10px] text-slate-500">
              {t("pack_code_label")}: <span className="font-mono font-bold tracking-widest text-slate-300">{result.code}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleShare}
            disabled={sharing}
            className={sheetBtn.primary}
          >
            {sharing ? <Loader2 size={18} className="animate-spin" /> : <Share2 size={18} />}
            {t("share_btn_share")}
          </button>
          <p className="text-[11px] text-slate-500 leading-relaxed">{t("pack_result_hint")}</p>
        </>
      ) : (
        <>
          <div className="space-y-3">
            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{t("pack_title_label")}</span>
              <input
                value={title}
                onChange={(e) => { setTitle(e.target.value.slice(0, 80)); setError(""); }}
                maxLength={80}
                disabled={creating}
                className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-sm text-white outline-none bg-white/[0.04] border border-white/[0.08] focus:border-emerald-500/40"
              />
            </label>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{t("pack_select_hint")}</span>
              <span className="font-mono text-emerald-300">{selectedIds.length}/{ordered.length}</span>
            </div>
          </div>

          <div className="pt-3 space-y-1.5">
            {ordered.map((h) => {
              const on = selected.has(h.id);
              const negative = h.type === "negative";
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => toggle(h.id)}
                  disabled={creating}
                  aria-pressed={on}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl border text-left transition-all ${
                    on ? "bg-emerald-500/[0.07] border-emerald-500/30" : "bg-white/[0.03] border-white/[0.06]"
                  }`}
                >
                  <HabitIcon emoji={h.emoji} name={h.name} size={16} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-white truncate">{cleanHabitName(h.name)}</span>
                    {negative && (
                      <span className="flex items-center gap-1 text-[10px] text-rose-300/80">
                        <ShieldAlert size={10} /> {t("pack_negative_note")}
                      </span>
                    )}
                  </span>
                  <span className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${on ? "bg-emerald-500 border-emerald-500" : "border-slate-600"}`}>
                    {on && <Check size={13} className="text-slate-950" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}
