// G16 — sinfni maktabga ulash (sinf sardori uchun, "A'zolar" bo'limida).
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { School, Loader2, Link2, Unlink, ChevronRight, RotateCw } from "lucide-react";
import { toast } from "sonner";
import type { GroupDetailState } from "../useGroupDetail";
import { getGroupSchool, attachClassToSchool, detachClassFromSchool } from "../../../../services/db";
import { normalizeSchoolCode } from "../../../../utils/schoolRanking";
import { useConfirmTap } from "../../../../hooks/useConfirmTap";
import { schoolErrKey } from "../../../school/schoolErrors";

export function SchoolCard({ s }: { s: GroupDetailState }) {
  const { t, isAdmin, isOwner, isClass, group } = s;
  const navigate = useNavigate();
  const confirm = useConfirmTap();
  const [school, setSchool] = useState<{ id: string; name: string } | null | undefined>(undefined);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  // Yuklash xatosi "maktab yo'q" deb ko'rinmasin (aks holda qayta ulashga urinib, kunlik limit sarflanadi)
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isAdmin || !isClass) return;
    let alive = true;
    setLoadFailed(false);
    getGroupSchool(group.id)
      .then((x) => { if (alive) setSchool(x); })
      .catch(() => { if (alive) { setSchool(undefined); setLoadFailed(true); } });
    return () => { alive = false; };
  }, [isAdmin, isClass, group.id, attempt]);

  if (!isAdmin || !isClass) return null;
  if (loadFailed) {
    return (
      <div className="card-surface p-3.5 flex items-center gap-2">
        <School size={15} className="text-sky-400 shrink-0" />
        <span className="flex-1 min-w-0 text-xs truncate" style={{ color: "var(--muted-foreground)" }}>{t('school_err_load')}</span>
        <button type="button" onClick={() => setAttempt((n) => n + 1)}
          className="min-h-11 px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium bg-white/[0.05] shrink-0" style={{ color: "var(--foreground)" }}>
          <RotateCw size={14} /> {t('retry')}
        </button>
      </div>
    );
  }
  if (school === undefined) return null;
  // Ulash faqat sinf egasiga (087); yordamchi sardor ko'radi, lekin ulamaydi
  if (!school && !isOwner) return null;

  async function attach() {
    const c = normalizeSchoolCode(code);
    if (c.length !== 8 || busy) return;
    setBusy(true);
    try {
      const r = await attachClassToSchool(group.id, c);
      if (r.status === "invalid") toast.error(t('school_code_invalid'));
      else { setSchool(r.institution || null); setCode(""); toast.success(t('school_attached')); }
    } catch (e: any) {
      toast.error(t(schoolErrKey(e)));
    } finally {
      setBusy(false);
    }
  }

  async function detach() {
    if (busy) return;
    setBusy(true);
    try { await detachClassFromSchool(group.id); setSchool(null); }
    catch (e: any) { toast.error(t(schoolErrKey(e))); }
    finally { setBusy(false); }
  }

  return (
    <div className="card-surface p-3.5 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <School size={15} className="text-sky-400 shrink-0" />
        <span className="flex-1 min-w-0 text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>
          {school ? school.name : t('school_card_title')}
        </span>
      </div>
      {school ? (
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => navigate(`/school?id=${school.id}`)}
            className="flex-1 min-w-0 h-11 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold bg-sky-400/15 text-sky-400 border border-sky-400/30">
            <span className="truncate">{t('school_open_ranking')}</span> <ChevronRight size={14} className="shrink-0" />
          </button>
          <button type="button" onClick={() => confirm.tap("detach", detach)} disabled={busy}
            aria-label={t('school_detach')} title={t('school_detach')}
            className={`h-11 rounded-xl flex items-center justify-center gap-1 shrink-0 text-xs font-medium ${confirm.isArmed("detach") ? "px-3 bg-rose-500/15 text-rose-400" : "w-11 bg-white/[0.05]"}`}
            style={confirm.isArmed("detach") ? undefined : { color: "var(--muted-foreground)" }}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Unlink size={14} />}
            {confirm.isArmed("detach") && !busy && t('school_detach_confirm')}
          </button>
        </div>
      ) : (
        <>
          <p className="text-[11px] leading-snug" style={{ color: "var(--muted-foreground)" }}>{t('school_card_hint')}</p>
          <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); attach(); }}>
            <input value={code} onChange={(e) => setCode(normalizeSchoolCode(e.target.value))} placeholder="A1B2C3D4"
              aria-label={t('school_code_label')} autoCapitalize="characters" spellCheck={false}
              className="flex-1 min-w-0 h-11 rounded-xl px-3 font-mono text-sm tracking-widest bg-white/[0.05] border border-white/[0.08] outline-none focus:border-sky-400/40"
              style={{ color: "var(--foreground)" }} />
            <button type="submit" disabled={normalizeSchoolCode(code).length !== 8 || busy}
              className="h-11 px-3.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold shrink-0 bg-sky-400/15 text-sky-400 border border-sky-400/30 disabled:opacity-40">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />} {t('school_attach_btn')}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
