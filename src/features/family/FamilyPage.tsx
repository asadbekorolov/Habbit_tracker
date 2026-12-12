// G15 — "Oila": ota-ona farzandining sinf natijasini ko'radi (o'quvchi kodi —
// uning roziligi), o'quvchi ota-onasiga kod beradi va istalgan payt uzadi.
import { useSearchParams } from "react-router-dom";
import {
  HeartHandshake, KeyRound, Loader2, Share2, Copy, ChevronRight, ArrowLeft, Unlink, ShieldCheck, CheckCircle2, Clock,
  XCircle, Circle, AlertTriangle, RotateCw, GraduationCap, Link2,
} from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { useLang } from "../../store/LangContext";
import { useConfirmTap } from "../../hooks/useConfirmTap";
import { useFamily, type FamilyState } from "./useFamily";
import { formatGuardianCode, normalizeGuardianCode, type GroupSummary, type HabitDayState } from "../../utils/guardianReport";
import { nameInitials } from "../../utils/publicName";
import { cleanHabitName } from "../../components/HabitIcon";
import type { FamilyPerson } from "../../services/db";

function Avatar({ p, size = 36 }: { p: Pick<FamilyPerson, "name" | "avatar_color" | "avatar_url">; size?: number }) {
  return (
    <div className="rounded-full flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden"
      style={{ width: size, height: size, background: p.avatar_color || "var(--color-emerald-400)", color: "var(--primary-foreground)" }}>
      {p.avatar_url ? <img src={p.avatar_url} alt="" style={{ width: size, height: size }} className="object-cover" /> : nameInitials(p.name)}
    </div>
  );
}

const STATE_ICON: Record<Exclude<HabitDayState, "off" | "missed">, { icon: typeof Circle; color: string; key: string }> = {
  done: { icon: CheckCircle2, color: "var(--color-emerald-400)", key: "family_state_done" },
  pending: { icon: Clock, color: "var(--color-amber-400)", key: "family_state_pending" },
  rejected: { icon: XCircle, color: "var(--coral-red)", key: "family_state_rejected" },
  todo: { icon: Circle, color: "var(--muted-foreground)", key: "family_state_todo" },
};

const fmt = (n: number) => (Number(n) || 0).toLocaleString("en-US").replace(/,/g, " ");
// "2026-12-12" -> "12.12" (ekran o'quvchi uchun ham)
const dayLabel = (iso: string) => { const [, m, d] = iso.split("-"); return d && m ? `${d}.${m}` : iso; };

function cellColor(planned: number, done: number): string {
  if (planned === 0) return "color-mix(in srgb, var(--foreground) 5%, transparent)";
  const r = done / planned;
  if (r >= 1) return "rgb(var(--brand-light-rgb) / 0.85)";
  if (r >= 0.5) return "rgb(var(--brand-light-rgb) / 0.45)";
  if (r > 0) return "color-mix(in srgb, var(--color-amber-400) 45%, transparent)";
  return "color-mix(in srgb, var(--coral-red) 35%, transparent)";
}

function GroupReportCard({ g, t }: { g: GroupSummary; t: (k: any) => string }) {
  const shown = g.todayHabits.filter((h) => h.state !== "off");
  return (
    <div className="card-surface p-3.5">
      <div className="flex items-center gap-2">
        <GraduationCap size={15} className="text-emerald-400 shrink-0" />
        <span className="flex-1 min-w-0 text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{g.name}</span>
        <span className="font-mono text-lg font-bold shrink-0" style={{ color: g.pct === null ? "var(--muted-foreground)" : "var(--color-emerald-400)" }}>
          {g.pct === null ? "—" : `${g.pct}%`}
        </span>
      </div>
      <p className="text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>
        {t('family_period_done').replace('{done}', fmt(g.done)).replace('{planned}', fmt(g.planned)).replace('{n}', fmt(g.days.length))}
      </p>
      <div className="grid gap-1 mt-2.5" style={{ gridTemplateColumns: `repeat(${g.days.length}, minmax(0, 1fr))` }}>
        {g.days.map((d) => (
          <div key={d.date} className="h-6 rounded-md" style={{ background: cellColor(d.planned, d.done) }}
            role="img" title={`${dayLabel(d.date)}: ${d.done}/${d.planned}`} aria-label={`${dayLabel(d.date)}: ${d.done}/${d.planned}`} />
        ))}
      </div>

      <p className="text-xs font-medium mt-3 mb-1.5" style={{ color: "var(--muted-foreground)" }}>{t('family_today')}</p>
      {shown.length === 0 ? (
        <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>{t('family_today_free')}</p>
      ) : (
        <div className="flex flex-col gap-1">
          {shown.map((h) => {
            const st = STATE_ICON[h.state as keyof typeof STATE_ICON];
            const Icon = st.icon;
            return (
              <div key={h.id} className="flex items-center gap-2 min-h-9 px-2.5 rounded-xl bg-white/[0.03]">
                <Icon size={15} className="shrink-0" style={{ color: st.color }} />
                <span className="flex-1 min-w-0 text-xs truncate" style={{ color: "var(--foreground)" }}>{cleanHabitName(h.name)}</span>
                <span className="text-[11px] shrink-0" style={{ color: st.color }}>{t(st.key)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ChildReportView({ f, t }: { f: FamilyState; t: (k: any) => string }) {
  const { child, report, reportLoading, openChild } = f;
  if (!child) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <button type="button" onClick={() => openChild(null)} aria-label={t('back')}
          className="w-11 h-11 rounded-xl flex items-center justify-center bg-white/[0.06] shrink-0">
          <ArrowLeft size={16} style={{ color: "var(--foreground)" }} />
        </button>
        <Avatar p={child} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{child.name}</p>
          <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t('family_report_sub')}</p>
        </div>
      </div>
      {reportLoading || !report ? (
        <div className="card-surface p-8 flex justify-center"><Loader2 size={20} className="animate-spin text-emerald-400" role="status" aria-label={t('loading')} /></div>
      ) : report.groups.length === 0 ? (
        <div className="card-surface p-6 flex flex-col items-center gap-2 text-center">
          <GraduationCap size={24} style={{ color: "var(--muted-foreground)" }} />
          <p className="text-sm" style={{ color: "var(--foreground)" }}>{t('family_no_class')}</p>
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>{t('family_no_class_hint')}</p>
        </div>
      ) : (
        report.groups.map((g) => <GroupReportCard key={g.id} g={g} t={t} />)
      )}
    </div>
  );
}

function PersonRow({ p, sub, onOpen, onRemove, removing, armed }: {
  p: FamilyPerson; sub: string; onOpen?: () => void; onRemove: () => void; removing: boolean; armed: boolean;
}) {
  const { t } = useLang();
  return (
    <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.03]">
      <button type="button" onClick={onOpen} disabled={!onOpen} className="flex-1 min-w-0 flex items-center gap-2.5 text-left">
        <Avatar p={p} />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium truncate" style={{ color: "var(--foreground)" }}>{p.name}</span>
          <span className="block text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>{sub}</span>
        </span>
        {onOpen && <ChevronRight size={16} className="shrink-0" style={{ color: "var(--muted-foreground)" }} />}
      </button>
      <button type="button" onClick={onRemove} disabled={removing} aria-label={`${armed ? t('family_unlink_confirm') : t('family_unlink')}: ${p.name}`} title={t('family_unlink')}
        className={`h-11 rounded-lg flex items-center justify-center gap-1 shrink-0 text-xs font-medium ${armed ? "px-2.5 bg-rose-500/15 text-rose-400" : "w-11"}`}
        style={armed ? undefined : { color: "var(--muted-foreground)" }}>
        {removing ? <Loader2 size={14} className="animate-spin" /> : <Unlink size={14} />}
        {armed && !removing && t('family_unlink_confirm')}
      </button>
    </div>
  );
}

export function FamilyView({ f }: { f: FamilyState }) {
  const { t } = useLang();
  const confirm = useConfirmTap();
  const { links, loadError, reload, code, setCode, joining, join, invite, creating, makeInvite, shareInvite, copyInvite, removingId, removeLink, child, openChild } = f;

  if (child) return <ChildReportView f={f} t={t} />;
  if (loadError && !links) {
    return (
      <div className="card-surface p-8 flex flex-col items-center gap-3">
        <AlertTriangle size={26} style={{ color: "var(--coral-red)" }} />
        <p className="text-sm text-center" style={{ color: "var(--foreground)" }}>{t('family_err_load')}</p>
        <button type="button" onClick={reload} className="flex items-center gap-1.5 px-4 min-h-11 rounded-xl text-sm font-medium bg-white/5" style={{ color: "var(--foreground)" }}>
          <RotateCw size={14} /> {t('retry')}
        </button>
      </div>
    );
  }
  if (!links) return <div className="card-surface p-8 flex justify-center"><Loader2 size={20} className="animate-spin text-emerald-400" role="status" aria-label={t('loading')} /></div>;

  const codeReady = normalizeGuardianCode(code).length === 10;
  return (
    <div className="flex flex-col gap-4">
      {/* Ota-ona tomoni */}
      <section className="card-surface p-3.5 flex flex-col gap-2.5">
        <p className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--foreground)" }}>
          <HeartHandshake size={16} className="text-emerald-400 shrink-0" /> {t('family_children')}
        </p>
        {links.children.map((p) => (
          <PersonRow key={p.link_id} p={p} sub={t('family_open_report')} onOpen={() => openChild(p)}
            removing={removingId === p.link_id} armed={confirm.isArmed(p.link_id)}
            onRemove={() => confirm.tap(p.link_id, () => removeLink(p))} />
        ))}
        <p className="text-[11px] leading-snug" style={{ color: "var(--muted-foreground)" }}>{t('family_enter_hint')}</p>
        <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); join(); }}>
          <input value={formatGuardianCode(code)} onChange={(e) => setCode(normalizeGuardianCode(e.target.value))}
            placeholder="ABCDE-12345" aria-label={t('family_code_label')} inputMode="text" autoCapitalize="characters" spellCheck={false}
            className="flex-1 min-w-0 h-11 rounded-xl px-3 font-mono text-sm tracking-widest bg-white/[0.05] border border-white/[0.08] outline-none focus:border-emerald-400/40"
            style={{ color: "var(--foreground)" }} />
          <button type="submit" disabled={!codeReady || joining}
            className="h-11 px-4 rounded-xl flex items-center gap-1.5 text-sm font-semibold shrink-0 bg-emerald-400 disabled:opacity-40" style={{ color: "var(--primary-foreground)" }}>
            {joining ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />} {t('family_link_btn')}
          </button>
        </form>
      </section>

      {/* O'quvchi tomoni */}
      <section className="card-surface p-3.5 flex flex-col gap-2.5">
        <p className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--foreground)" }}>
          <ShieldCheck size={16} className="text-sky-400 shrink-0" /> {t('family_guardians')}
        </p>
        <p className="text-[11px] leading-snug" style={{ color: "var(--muted-foreground)" }}>{t('family_privacy')}</p>
        {links.guardians.map((p) => (
          <PersonRow key={p.link_id} p={p} sub={t('family_guardian_sub')}
            removing={removingId === p.link_id} armed={confirm.isArmed(p.link_id)}
            onRemove={() => confirm.tap(p.link_id, () => removeLink(p))} />
        ))}
        {invite ? (
          <div className="rounded-xl p-3 bg-sky-400/[0.06] border border-sky-400/25 flex flex-col items-center gap-2">
            <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t('family_code_for_parent')}</p>
            <p className="font-mono text-2xl font-bold tracking-widest" style={{ color: "var(--foreground)" }}>{formatGuardianCode(invite.code)}</p>
            <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t('family_code_expires')}</p>
            <div className="flex gap-1.5 w-full">
              <button type="button" onClick={copyInvite}
                className="flex-1 h-11 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium bg-white/[0.06]" style={{ color: "var(--foreground)" }}>
                <Copy size={14} /> {t('copy')}
              </button>
              <button type="button" onClick={shareInvite}
                className="flex-1 h-11 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold bg-sky-400/15 text-sky-400 border border-sky-400/30">
                <Share2 size={14} /> {t('family_share_btn')}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={makeInvite} disabled={creating}
            className="h-11 rounded-xl flex items-center justify-center gap-1.5 text-sm font-semibold bg-sky-400/15 text-sky-400 border border-sky-400/30 disabled:opacity-60">
            {creating ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />} {t('family_make_code')}
          </button>
        )}
      </section>
    </div>
  );
}

export function FamilyPage() {
  const { t } = useLang();
  const [params] = useSearchParams();
  const f = useFamily(t, params.get("code") || "");
  return (
    <div className="max-w-2xl">
      <PageHeader title={t('family_title')} subtitle={t('family_sub')} />
      <FamilyView f={f} />
    </div>
  );
}
