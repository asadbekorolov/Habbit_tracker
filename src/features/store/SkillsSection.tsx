// Do'kon — "Skillar": tangaga soatlik kuch bonuslari (062). Har kuchga faol
// bonus jami 15 dan oshmaydi. Asosiy kuch faqat odatlardan o'sadi.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Brain, Coins, Dumbbell, HeartPulse, Loader2, Lock, Timer, Wind, type LucideIcon } from "lucide-react";
import type { Profile } from "../../services/supabase";
import { useLang } from "../../store/LangContext";
import { useCharacterStats, useSkillPurchase } from "../../hooks/useCharacterStats";
import { SKILLS, SKILL_CAP, STAT_KINDS, STAT_LABEL_KEY, remainingLabel, skillRoom, type SkillItem, type StatKind } from "../../utils/characterStats";

const STAT_ICON: Record<StatKind, LucideIcon> = { strength: Dumbbell, speed: Wind, stamina: HeartPulse, will: Brain };

export interface SkillsSectionProps {
  profile: Profile;
  confirmBuy: (item: { id: string; name: string; price: number }, action: () => Promise<void>) => void;
  onCoinsChange: (coins: number) => void;
}

export function SkillsSection({ profile, confirmBuy, onCoinsChange }: SkillsSectionProps) {
  const { t } = useLang();
  const { stats } = useCharacterStats(profile.id);
  const purchase = useSkillPurchase(profile.id);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Qolgan vaqt daqiqada bir yangilanadi
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const skillName = (s: SkillItem) =>
    t("skill_name").replace("{stat}", t(STAT_LABEL_KEY[s.stat])).replace("{bonus}", String(s.bonus)).replace("{h}", String(s.hours));

  function buy(s: SkillItem) {
    const name = skillName(s);
    confirmBuy({ id: s.id, name, price: s.price }, async () => {
      setBusy(s.id);
      try {
        const coins = await purchase(s.id);
        onCoinsChange(coins);
        toast.success(t("skill_bought").replace("{name}", name));
      } catch (e: any) {
        toast.error(e?.message || t("store_purchase_error"));
      } finally {
        setBusy(null);
      }
    });
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-1">
        <Timer className="w-4 h-4 text-emerald-400" />
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">{t("skills_title")}</h3>
        <span className="ml-auto text-[11px] font-bold text-amber-300">{t("avatar_power")} <span className="font-mono">{stats.power || "—"}</span></span>
      </div>
      <p className="text-[11px] text-slate-400 mb-3 leading-snug">{t("skills_hint").replace("{cap}", String(SKILL_CAP))}</p>

      <div className="space-y-2.5">
        {STAT_KINDS.map((stat) => {
          const Icon = STAT_ICON[stat];
          const active = stats.skills.filter((s) => s.stat === stat);
          const room = skillRoom(stats, stat);
          return (
            <div key={stat} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3" style={{ background: "#0d121c" }}>
              <div className="flex items-center gap-2.5 mb-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center">
                  <Icon className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white leading-tight">{t(STAT_LABEL_KEY[stat])}</p>
                  <p className="text-[10px] text-slate-500">
                    {t("skills_base")} <span className="font-mono">{stats.base[stat] || "—"}</span>
                    {stats.equipment[stat] > 0 && <> · {t("skills_equip")} <span className="font-mono">+{stats.equipment[stat]}</span></>}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-black font-mono text-white leading-none">{stats.total[stat] || "—"}</p>
                  {stats.skillBonus[stat] > 0 && <p className="text-[10px] font-mono font-bold text-emerald-400">+{stats.skillBonus[stat]}</p>}
                </div>
              </div>

              {active.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {active.map((a) => {
                    const left = remainingLabel(a.expiresAt, now);
                    return left ? (
                      <span key={a.skillId + a.expiresAt} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-mono font-bold text-emerald-300">
                        <Timer className="w-3 h-3" /> +{a.bonus} · {left}
                      </span>
                    ) : null;
                  })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {SKILLS.filter((s) => s.stat === stat).map((s) => {
                  const blocked = s.bonus > room;
                  const isBusy = busy === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={blocked || isBusy}
                      onClick={() => buy(s)}
                      className={`rounded-xl px-1.5 py-2 text-center border transition-all active:scale-95 ${
                        blocked ? "border-slate-800 bg-slate-900/40 text-slate-600" : "border-amber-500/30 bg-amber-500/10 text-amber-200"
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                      ) : (
                        <>
                          <span className="block text-xs font-black font-mono">+{s.bonus}</span>
                          <span className="block text-[10px] text-slate-400">{t("skills_hours").replace("{h}", String(s.hours))}</span>
                          <span className="flex items-center justify-center gap-0.5 text-[11px] font-mono font-bold mt-0.5">
                            {blocked ? <Lock className="w-3 h-3" /> : <Coins className="w-3 h-3" />} {s.price}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
