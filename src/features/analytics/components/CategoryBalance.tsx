// Tahlil (Analytics) — Yo'nalishlar balansi.
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import type { AnalyticsData } from "../useAnalyticsData";
import { domainLabel } from "../../../utils/habitCategory";

const DOMAIN_COLOR: Record<string, string> = {
  Rivojlanish: "#A855F7",
  "Sog'lik": "#10B981",
  Ruhiyat: "#F472B6",
  Mehnat: "#22D3EE",
};

export function CategoryBalance({ s }: { s: AnalyticsData }) {
  const { t, categoryBalance, card, periodLabel } = s;
  const max = Math.max(...categoryBalance.map((c) => c.done), 1);

  return (
    <div style={card}>
      <div className="flex items-center gap-2 mb-1">
        <div className="p-2 rounded-xl bg-purple-400/10">
          <Sparkles size={16} className="text-purple-400" />
        </div>
        <h3 className="font-semibold text-sm text-white">{t("an_cat_title")}</h3>
      </div>
      <p className="text-[11px] text-slate-400 mb-4">
        {t("an_cat_sub").replace("{p}", periodLabel)}
      </p>
      <div className="space-y-4">
        {categoryBalance.map(({ domain, done, habitCount }) => {
          const pct = Math.round((done / max) * 100);
          const color = DOMAIN_COLOR[domain] ?? "#A855F7";
          return (
            <div key={domain}>
              <div className="flex justify-between items-baseline text-[11px] mb-1 font-medium">
                <span className="text-slate-300">
                  {domainLabel(t, domain)}
                  {habitCount > 0 && <span className="text-slate-500 font-normal"> · {t("hab_n_habits").replace("{n}", String(habitCount))}</span>}
                </span>
                <span className="text-white font-mono">{t("anl_n_times").replace("{n}", String(done))}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  className="h-full rounded-full"
                  style={{ background: color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
