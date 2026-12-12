// G16 — "Maktab": sinflar reytingi (faqat umumlashgan ko'rsatkichlar),
// maktab kodi (egasi uchun) va yangi maktab yaratish.
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  School, Loader2, Copy, Share2, RotateCw, Trash2, Pencil, Check, X, Plus, Unlink, AlertTriangle, Users, Trophy, GraduationCap,
} from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { useLang } from "../../store/LangContext";
import { useConfirmTap } from "../../hooks/useConfirmTap";
import { rankClasses, schoolTotals } from "../../utils/schoolRanking";
import { useSchool, SCHOOL_PERIODS, type SchoolState } from "./useSchool";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex-1 min-w-0 rounded-xl bg-white/[0.04] px-2.5 py-2">
      <p className="font-mono text-lg font-bold leading-tight" style={{ color: "var(--foreground)" }}>{value}</p>
      <p className="text-[10px] truncate" style={{ color: "var(--muted-foreground)" }}>{label}</p>
    </div>
  );
}

const pctText = (p: number | null) => (p === null ? "—" : `${p}%`);
const fmt = (n: number) => (Number(n) || 0).toLocaleString("en-US").replace(/,/g, " ");
const barColor = (p: number | null) => (p === null ? "bg-white/10" : p >= 80 ? "bg-emerald-400" : p >= 50 ? "bg-amber-400" : "bg-rose-400");

function Ranking({ s }: { s: SchoolState }) {
  const { t } = useLang();
  const confirm = useConfirmTap();
  const { overview, overviewLoading, overviewError, loadOverview, days, setDays, detach, busy } = s;
  if (!overview) {
    if (overviewError && !overviewLoading) {
      return (
        <div className="card-surface p-6 flex flex-col items-center gap-3">
          <AlertTriangle size={22} style={{ color: "var(--coral-red)" }} />
          <p className="text-sm text-center" style={{ color: "var(--foreground)" }}>{t('school_err_load')}</p>
          <button type="button" onClick={loadOverview} className="flex items-center gap-1.5 px-4 min-h-11 rounded-xl text-sm font-medium bg-white/5" style={{ color: "var(--foreground)" }}>
            <RotateCw size={14} /> {t('retry')}
          </button>
        </div>
      );
    }
    return overviewLoading
      ? <div className="card-surface p-8 flex justify-center"><Loader2 size={20} className="animate-spin text-emerald-400" role="status" aria-label={t('loading')} /></div>
      : null;
  }
  const rows = rankClasses(overview.classes);
  const tot = schoolTotals(overview.classes);

  return (
    <section className="card-surface p-3.5 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Trophy size={15} className="text-amber-400 shrink-0" />
        <span className="flex-1 min-w-0 text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{t('school_ranking')}</span>
        <div className="flex rounded-xl bg-white/[0.05] shrink-0">
          {SCHOOL_PERIODS.map((d) => (
            <button key={d} type="button" onClick={() => setDays(d)} aria-pressed={days === d}
              className={`h-11 px-2.5 rounded-xl text-xs font-medium ${days === d ? "bg-white/[0.12]" : ""}`}
              style={{ color: days === d ? "var(--foreground)" : "var(--muted-foreground)" }}>
              {t('school_days').replace('{n}', String(d))}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-1.5">
        <Stat label={t('school_stat_classes')} value={fmt(rows.length)} />
        <Stat label={t('school_stat_students')} value={fmt(tot.members)} />
        <Stat label={t('school_stat_avg')} value={pctText(tot.pct)} />
        <Stat label={t('school_stat_today')} value={pctText(tot.todayPct)} />
      </div>

      {rows.length === 0 ? (
        <div className="py-6 flex flex-col items-center gap-2 text-center">
          <GraduationCap size={24} style={{ color: "var(--muted-foreground)" }} />
          <p className="text-sm" style={{ color: "var(--foreground)" }}>{t('school_no_classes')}</p>
          <p className="text-xs max-w-xs" style={{ color: "var(--muted-foreground)" }}>{t('school_no_classes_hint')}</p>
        </div>
      ) : (
        <div className={`flex flex-col gap-1.5 ${overviewLoading ? "opacity-60" : ""}`}>
          {rows.map((c) => {
            const key = `detach:${c.group_id}`;
            return (
              <div key={c.group_id} className={`flex items-center gap-2.5 p-2 rounded-xl ${c.mine ? "bg-emerald-400/[0.07] border border-emerald-400/20" : "bg-white/[0.03]"}`}>
                <span className="w-7 text-center font-mono text-sm font-bold shrink-0"
                  style={{ color: c.rank === 1 ? "var(--color-amber-400)" : "var(--muted-foreground)" }}>{c.rank ?? "—"}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-medium truncate" style={{ color: "var(--foreground)" }}>{c.name}</span>
                    {c.mine && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-400/15 text-emerald-400 shrink-0">{t('school_mine')}</span>}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100}
                      aria-valuenow={c.pct ?? undefined} aria-label={c.name}>
                      <div className={`h-full rounded-full ${barColor(c.pct)}`} style={{ width: `${c.pct ?? 0}%` }} />
                    </div>
                    <span className="flex items-center gap-0.5 text-[11px] shrink-0" style={{ color: "var(--muted-foreground)" }}>
                      <Users size={11} /> <span className="font-mono">{fmt(c.members)}</span>
                    </span>
                  </div>
                </div>
                <span className="w-11 text-right font-mono text-sm font-bold shrink-0" style={{ color: c.pct === null ? "var(--muted-foreground)" : "var(--foreground)" }}
                  title={c.hidden ? t('school_pct_hidden') : undefined} aria-label={c.hidden ? t('school_pct_hidden') : undefined}>
                  {pctText(c.pct)}
                </span>
                {(overview.is_owner || c.mine) && (
                  <button type="button" onClick={() => confirm.tap(key, () => detach(c.group_id))} disabled={!!busy}
                    aria-label={`${confirm.isArmed(key) ? t('school_detach_confirm') : t('school_detach')}: ${c.name}`} title={t('school_detach')}
                    className={`h-11 rounded-lg flex items-center justify-center gap-1 shrink-0 text-xs font-medium ${confirm.isArmed(key) ? "px-2 bg-rose-500/15 text-rose-400" : "w-11"}`}
                    style={confirm.isArmed(key) ? undefined : { color: "var(--muted-foreground)" }}>
                    {busy === key ? <Loader2 size={14} className="animate-spin" /> : <Unlink size={14} />}
                    {confirm.isArmed(key) && busy !== key && t('school_detach_confirm')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="text-[11px] leading-snug" style={{ color: "var(--muted-foreground)" }}>{t('school_privacy')}</p>
    </section>
  );
}

function OwnerPanel({ s }: { s: SchoolState }) {
  const { t } = useLang();
  const confirm = useConfirmTap();
  const { overview, busy, shareCode, copyCode, resetCode, remove, rename } = s;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  if (!overview?.is_owner || !overview.code || overview.id !== s.current?.id) return null;

  return (
    <section className="card-surface p-3.5 flex flex-col gap-2.5">
      {editing ? (
        <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); rename(name).then((ok) => { if (ok) setEditing(false); }); }}>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus aria-label={t('school_name')}
            className="flex-1 min-w-0 h-11 rounded-xl px-3 text-sm bg-white/[0.05] border border-white/[0.08] outline-none focus:border-emerald-400/40"
            style={{ color: "var(--foreground)" }} />
          <button type="submit" disabled={name.trim().length < 2 || busy === "rename"} aria-label={t('save')}
            className="w-11 h-11 rounded-xl flex items-center justify-center bg-emerald-400 shrink-0 disabled:opacity-40" style={{ color: "var(--primary-foreground)" }}>
            {busy === "rename" ? <Loader2 size={15} className="animate-spin" /> : <Check size={16} />}
          </button>
          <button type="button" onClick={() => setEditing(false)} aria-label={t('cancel')}
            className="w-11 h-11 rounded-xl flex items-center justify-center bg-white/[0.06] shrink-0" style={{ color: "var(--foreground)" }}>
            <X size={16} />
          </button>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <School size={16} className="text-sky-400 shrink-0" />
          <span className="flex-1 min-w-0 text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{overview.name}</span>
          <button type="button" onClick={() => { setName(overview.name); setEditing(true); }} aria-label={t('school_rename')} title={t('school_rename')}
            className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0" style={{ color: "var(--muted-foreground)" }}>
            <Pencil size={14} />
          </button>
        </div>
      )}

      <div className="rounded-xl p-3 bg-sky-400/[0.06] border border-sky-400/25 flex flex-col items-center gap-1.5">
        <p className="text-[11px] text-center" style={{ color: "var(--muted-foreground)" }}>{t('school_code_for_teachers')}</p>
        <p className="font-mono text-2xl font-bold tracking-widest" style={{ color: "var(--foreground)" }}>{overview.code}</p>
        <div className="flex gap-1.5 w-full mt-1">
          <button type="button" onClick={copyCode}
            className="flex-1 h-11 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium bg-white/[0.06]" style={{ color: "var(--foreground)" }}>
            <Copy size={14} /> {t('copy')}
          </button>
          <button type="button" onClick={shareCode}
            className="flex-1 h-11 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold bg-sky-400/15 text-sky-400 border border-sky-400/30">
            <Share2 size={14} /> {t('school_share_btn')}
          </button>
        </div>
      </div>

      <div className="flex gap-1.5">
        <button type="button" onClick={() => confirm.tap("code", resetCode)} disabled={!!busy}
          className={`flex-1 min-w-0 h-11 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium ${confirm.isArmed("code") ? "bg-amber-400/15 text-amber-400" : "bg-white/[0.05]"}`}
          style={confirm.isArmed("code") ? undefined : { color: "var(--muted-foreground)" }}>
          {busy === "code" ? <Loader2 size={14} className="animate-spin" /> : <RotateCw size={14} className="shrink-0" />}
          <span className="truncate">{confirm.isArmed("code") ? t('school_code_reset_confirm') : t('school_code_reset')}</span>
        </button>
        <button type="button" onClick={() => confirm.tap("delete", remove)} disabled={!!busy}
          className={`flex-1 min-w-0 h-11 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium ${confirm.isArmed("delete") ? "bg-rose-500/15 text-rose-400" : "bg-white/[0.05]"}`}
          style={confirm.isArmed("delete") ? undefined : { color: "var(--muted-foreground)" }}>
          {busy === "delete" ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} className="shrink-0" />}
          <span className="truncate">{confirm.isArmed("delete") ? t('school_delete_confirm') : t('school_delete')}</span>
        </button>
      </div>
      {confirm.isArmed("delete") && <p className="text-[11px] text-center" style={{ color: "var(--muted-foreground)" }}>{t('school_delete_hint')}</p>}
    </section>
  );
}

function CreateCard({ s, intro }: { s: SchoolState; intro: boolean }) {
  const { t } = useLang();
  const { newName, setNewName, create, busy } = s;
  return (
    <section className="card-surface p-3.5 flex flex-col gap-2.5">
      <p className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--foreground)" }}>
        <Plus size={16} className="text-emerald-400 shrink-0" /> {t('school_create')}
      </p>
      {intro && <p className="text-[11px] leading-snug" style={{ color: "var(--muted-foreground)" }}>{t('school_create_hint')}</p>}
      <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); create(); }}>
        <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} placeholder={t('school_name_ph')} aria-label={t('school_name')}
          className="flex-1 min-w-0 h-11 rounded-xl px-3 text-sm bg-white/[0.05] border border-white/[0.08] outline-none focus:border-emerald-400/40"
          style={{ color: "var(--foreground)" }} />
        <button type="submit" disabled={newName.trim().length < 2 || !!busy}
          className="h-11 px-4 rounded-xl flex items-center gap-1.5 text-sm font-semibold shrink-0 bg-emerald-400 disabled:opacity-40" style={{ color: "var(--primary-foreground)" }}>
          {busy === "create" ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} {t('create')}
        </button>
      </form>
      <p className="text-[11px] leading-snug" style={{ color: "var(--muted-foreground)" }}>{t('school_teacher_hint')}</p>
    </section>
  );
}

export function SchoolView({ s }: { s: SchoolState }) {
  const { t } = useLang();
  const { schools, loadError, reload, current, selectSchool } = s;

  if (loadError && !schools) {
    return (
      <div className="card-surface p-8 flex flex-col items-center gap-3">
        <AlertTriangle size={26} style={{ color: "var(--coral-red)" }} />
        <p className="text-sm text-center" style={{ color: "var(--foreground)" }}>{t('school_err_load')}</p>
        <button type="button" onClick={reload} className="flex items-center gap-1.5 px-4 min-h-11 rounded-xl text-sm font-medium bg-white/5" style={{ color: "var(--foreground)" }}>
          <RotateCw size={14} /> {t('retry')}
        </button>
      </div>
    );
  }
  if (!schools) return <div className="card-surface p-8 flex justify-center"><Loader2 size={20} className="animate-spin text-emerald-400" role="status" aria-label={t('loading')} /></div>;

  return (
    <div className="flex flex-col gap-4">
      {schools.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" style={{ scrollbarWidth: "none" }}>
          {schools.map((x) => (
            <button key={x.id} type="button" onClick={() => selectSchool(x.id)} aria-pressed={current?.id === x.id}
              className={`h-11 px-3 rounded-xl text-xs font-medium shrink-0 max-w-[200px] truncate ${current?.id === x.id ? "bg-white/[0.12]" : "bg-white/[0.04]"}`}
              style={{ color: "var(--foreground)" }}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      {current && !current.is_owner && (
        <div className="flex items-center gap-2 px-1">
          <School size={16} className="text-sky-400 shrink-0" />
          <span className="text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{current.name}</span>
        </div>
      )}
      {current && <OwnerPanel key={current.id} s={s} />}
      {current && <Ranking s={s} />}
      <CreateCard s={s} intro={schools.length === 0} />
    </div>
  );
}

export function SchoolPage() {
  const { t } = useLang();
  const [params] = useSearchParams();
  const s = useSchool(t, params.get("id"));
  return (
    <div className="max-w-2xl">
      <PageHeader title={t('school_title')} subtitle={t('school_sub')} />
      <SchoolView s={s} />
    </div>
  );
}
