// Profil → kuzatuvchilar / kuzatilayotganlar ro'yxati. Foydalanuvchini bossangiz —
// uning ommaviy profili ochiladi.
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { X, Loader2, Users } from "lucide-react";
import { useLang } from "../../../store/LangContext";
import { useScrollLock } from "../../../hooks/useScrollLock";
import { getFollowersList, getFollowingList } from "../../../services/db";
import { getLevel } from "../../../utils/levels";

export type FollowListKind = "followers" | "following";

interface FollowUser {
  id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  avatar_color: string | null;
  score: number | null;
}

interface Props {
  userId: string;
  kind: FollowListKind;
  onKindChange: (k: FollowListKind) => void;
  counts: { followers: number; following: number };
  onClose: () => void;
  onUserClick?: (userId: string) => void;
}

export function FollowListModal({ userId, kind, onKindChange, counts, onClose, onUserClick }: Props) {
  const { t } = useLang();
  useScrollLock(true);
  const q = useQuery({
    queryKey: ["followList", kind, userId],
    queryFn: () => (kind === "followers" ? getFollowersList(userId) : getFollowingList(userId)) as Promise<FollowUser[]>,
    staleTime: 60_000,
    meta: { persist: false },
  });
  const list = q.data ?? [];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm overscroll-contain"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[80vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-app border border-slate-800/80"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 pb-3 flex items-center gap-2 shrink-0">
          <div className="flex-1 grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-900/70 border border-slate-800" role="tablist">
            {(["followers", "following"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => onKindChange(k)}
                className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  kind === k ? "bg-emerald-500 text-slate-950" : "text-slate-300"
                }`}
              >
                {t(k === "followers" ? "profile_followers_list" : "profile_following_list").replace("{n}", String(counts[k]))}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            data-modal-close-trigger
            aria-label={t("ref_close")}
            className="w-9 h-9 rounded-xl bg-white/[0.07] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X size={16} className="text-slate-400" />
          </button>
        </div>

        <div className="px-4 pb-4 overflow-y-auto overscroll-contain touch-pan-y min-h-[30vh] space-y-1.5">
          {q.isPending ? (
            <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-emerald-400" /></div>
          ) : list.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-slate-500">
              <Users className="w-8 h-8" />
              <p className="text-sm">{t(kind === "followers" ? "profile_no_followers" : "profile_no_following")}</p>
            </div>
          ) : (
            list.map((u) => {
              const name = u.display_name || u.username || "—";
              const lv = getLevel(u.score ?? 0);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => { onClose(); onUserClick?.(u.id); }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-slate-900/50 border border-slate-800/80 text-left active:scale-[0.99] cursor-pointer"
                >
                  {u.avatar_url ? (
                    <img src={u.avatar_url} alt="" className="w-10 h-10 rounded-2xl object-cover shrink-0" />
                  ) : (
                    <span
                      className="w-10 h-10 rounded-2xl flex items-center justify-center text-sm font-black text-[#0E1117] shrink-0"
                      style={{ background: u.avatar_color || "var(--brand)" }}
                    >
                      {name[0].toUpperCase()}
                    </span>
                  )}
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-white truncate">{name}</span>
                    {u.username && <span className="block text-[11px] text-slate-400 truncate">@{u.username}</span>}
                  </span>
                  <span className="text-[11px] font-bold font-mono text-emerald-300 shrink-0">LVL {lv.level}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
