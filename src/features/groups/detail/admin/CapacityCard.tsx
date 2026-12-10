// G14 — a'zolar limiti: sardorlarga guruh sig'imi va Star taklifi.
import { useNavigate } from "react-router-dom";
import { Users, Star, ChevronRight } from "lucide-react";
import type { GroupDetailState } from "../useGroupDetail";
import { capacityLevel, capacityPct, FREE_MEMBER_LIMIT, STAR_MEMBER_LIMIT } from "../../../../utils/groupLimit";

const TONE = {
  ok: { bar: "bg-emerald-400", text: "var(--color-emerald-400)", border: "rgba(255,255,255,0.06)" },
  near: { bar: "bg-amber-400", text: "#FBBF24", border: "rgba(251,191,36,0.3)" },
  full: { bar: "bg-rose-400", text: "#FB7185", border: "rgba(251,113,133,0.35)" },
} as const;

export function CapacityCard({ s }: { s: GroupDetailState }) {
  const { t, isAdmin, isOwner, capacity } = s;
  const navigate = useNavigate();
  if (!isAdmin || !capacity) return null;
  const level = capacityLevel(capacity);
  const tone = TONE[level];
  const fill = (k: string) => t(k as any).replace('{free}', String(FREE_MEMBER_LIMIT)).replace('{star}', String(STAR_MEMBER_LIMIT));

  return (
    <div className="card-surface p-3.5" style={{ border: `1px solid ${tone.border}` }}>
      <div className="flex items-center gap-2">
        <Users size={15} className="shrink-0" style={{ color: tone.text }} />
        <span className="flex-1 min-w-0 text-sm font-semibold truncate" style={{ color: "var(--foreground)" }}>{t('groups_cap_title')}</span>
        {capacity.star && (
          <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-400 shrink-0">
            <Star size={10} fill="currentColor" /> Star
          </span>
        )}
        <span className="font-mono text-sm shrink-0" style={{ color: tone.text }}>
          {capacity.count}<span style={{ color: "var(--muted-foreground)" }}>/{capacity.limit}</span>
        </span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${capacityPct(capacity)}%` }} />
      </div>

      {level !== "ok" && (
        <p className="text-xs mt-2.5 font-medium" style={{ color: tone.text }}>
          {level === "full" ? t('groups_cap_full') : t('groups_cap_near')}
        </p>
      )}
      {level !== "ok" && !capacity.star && (
        <>
          <p className="text-[11px] mt-1 leading-snug" style={{ color: "var(--muted-foreground)" }}>
            {fill('groups_cap_free_hint')}{isOwner ? "" : ` ${t('groups_cap_owner_hint')}`}
          </p>
          {isOwner && (
            <button type="button" onClick={() => navigate("/store")}
              className="mt-2.5 w-full h-10 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold bg-amber-400/15 text-amber-400 border border-amber-400/30">
              <Star size={13} fill="currentColor" /> {t('groups_cap_get_star')} <ChevronRight size={13} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
