// G8 — ta'lim rejimi: faolsizlik kartasi, o'qituvchi izohi, guruh turi
// oynasi va QR kod bilan taklif.
import { useMemo, useState } from "react";
import { UserX, BellRing, Check, Loader2, ChevronDown, Eye, CheckCircle2, Circle, Users, GraduationCap, QrCode } from "lucide-react";
import type { GroupDetailState } from "../useGroupDetail";
import { Sheet } from "../../../../components/Sheet";
import { MemberAvatar } from "../social/SocialParts";
import { publicName } from "../../../../utils/publicName";
import { qrMatrix } from "../../../../utils/qr";
import type { GroupKind } from "../../../../utils/groupKind";

const PREVIEW = 4;

export function InactiveCard({ s }: { s: GroupDetailState }) {
  const { t, isAdmin, inactive, profileById, nudged, nudgingId, handleNudge, habitsToday } = s;
  const [expanded, setExpanded] = useState(false);
  if (!isAdmin || inactive.length === 0) return null;
  const shown = expanded ? inactive : inactive.slice(0, PREVIEW);

  return (
    <div className="card-surface p-3.5" style={{ border: "1px solid rgba(248,113,113,0.22)" }}>
      <div className="flex items-start gap-2.5 mb-2.5">
        <UserX size={16} className="text-rose-400 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>
            {t("groups_inactive_title")} <span className="font-mono opacity-60">{inactive.length}</span>
          </p>
          <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t("groups_inactive_hint")}</p>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        {shown.map((m) => {
          const p = profileById[m.id];
          const sent = nudged.has(m.id);
          return (
            <div key={m.id} className="flex items-center gap-2.5">
              <MemberAvatar p={p} />
              <div className="flex-1 min-w-0">
                <p className="text-sm truncate" style={{ color: "var(--foreground)" }}>{publicName(p)}</p>
                <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
                  {m.lastDate ? t("groups_inactive_days").replace("{n}", String(m.days)) : t("groups_inactive_never")}
                </p>
              </div>
              {habitsToday.length > 0 && (
                <button type="button" onClick={() => handleNudge(m.id)} disabled={sent || !!nudgingId}
                  className={`h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 shrink-0 ${
                    sent ? "bg-white/[0.04] text-[var(--muted-foreground)]" : "bg-amber-400/10 text-amber-400 border border-amber-400/25"}`}>
                  {nudgingId === m.id ? <Loader2 size={13} className="animate-spin" /> : sent ? <Check size={13} /> : <BellRing size={13} />}
                  {sent ? t("groups_nudged") : t("groups_nudge")}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {inactive.length > PREVIEW && (
        <button type="button" onClick={() => setExpanded(!expanded)}
          className="mt-2 h-9 w-full rounded-xl text-xs font-medium flex items-center justify-center gap-1 bg-white/[0.04]"
          style={{ color: "var(--muted-foreground)" }}>
          <ChevronDown size={13} className={expanded ? "rotate-180" : ""} />
          {expanded ? t("groups_show_less") : t("groups_show_all_n").replace("{n}", String(inactive.length))}
        </button>
      )}
    </div>
  );
}

/** Sinfda o'qituvchi: belgilamaydi — kuzatadi va tasdiqlaydi */
export function ObserverNote({ s }: { s: GroupDetailState }) {
  if (!s.isObserver) return null;
  return (
    <div className="card-surface flex items-start gap-3 p-3.5" style={{ border: "1px solid rgba(56,189,248,0.22)" }}>
      <Eye size={16} className="text-sky-400 shrink-0 mt-0.5" />
      <p className="flex-1 text-xs leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{s.t("groups_observer_note")}</p>
    </div>
  );
}

export function GroupKindSheet({ s }: { s: GroupDetailState }) {
  const { t, showKind, setShowKind, groupKind, savingKind, saveGroupKind } = s;
  return (
    <Sheet
      open={showKind}
      onClose={() => setShowKind(false)}
      variant="dialog"
      title={t("groups_kind")}
      description={t("groups_kind_hint")}
      icon={<GraduationCap className="w-5 h-5 text-sky-400" />}
      tone="neutral"
    >
      <div className="flex flex-col gap-2">
        {([
          ["friends", Users, t("groups_kind_friends"), t("groups_kind_friends_desc")],
          ["class", GraduationCap, t("groups_kind_class"), t("groups_kind_class_desc")],
        ] as const).map(([kind, Icon, label, desc]) => {
          const active = groupKind === kind;
          return (
            <button key={kind} type="button" role="radio" aria-checked={active} disabled={savingKind}
              onClick={() => saveGroupKind(kind as GroupKind)}
              className={`w-full flex items-start gap-3 p-3 rounded-xl text-left border disabled:opacity-60 ${
                active ? "bg-emerald-400/10 border-emerald-400/30" : "bg-white/5 border-transparent"}`}>
              {active ? <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" /> : <Circle size={18} className="shrink-0 mt-0.5" style={{ color: "var(--muted-foreground)" }} />}
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-medium" style={{ color: "var(--foreground)" }}><Icon size={14} /> {label}</span>
                <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{desc}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

/** Oq fonda QR (chetida bo'sh hoshiya — skanerlar uchun shart) */
export function QrSvg({ text, size = 240, label = "QR" }: { text: string; size?: number; label?: string }) {
  const path = useMemo(() => {
    try {
      const m = qrMatrix(text);
      let d = "";
      m.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
      return { d, n: m.length + 8 };
    } catch {
      return null;
    }
  }, [text]);
  if (!path) return null;
  return (
    <svg viewBox={`0 0 ${path.n} ${path.n}`} width={size} height={size} role="img" aria-label={label}
      shapeRendering="crispEdges" style={{ background: "#fff", borderRadius: 12, maxWidth: "100%", height: "auto" }}>
      <path d={path.d} fill="#000" />
    </svg>
  );
}

/** Ekranga chiqarish uchun katta QR + kod (sinf doskasi / proyektor) */
export function InviteQrSheet({ open, onClose, s }: { open: boolean; onClose: () => void; s: GroupDetailState }) {
  const { t, inviteLink, inviteCode, groupName } = s;
  return (
    <Sheet open={open} onClose={onClose} size="lg" title={groupName} description={t("groups_qr_hint")}
      icon={<QrCode className="w-5 h-5" />} tone="neutral">
      <div className="flex flex-col items-center gap-4 py-2">
        {inviteLink && <QrSvg text={inviteLink} size={300} label={t('groups_qr_show')} />}
        <div className="text-center">
          <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{t("groups_invite_code")}</p>
          <p className="text-3xl font-black font-mono tracking-[0.25em]" style={{ color: "var(--foreground)" }}>{inviteCode || "—"}</p>
        </div>
      </div>
    </Sheet>
  );
}
