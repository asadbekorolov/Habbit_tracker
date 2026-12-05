// Admin panel.
import { Loader2, Gift, Eye, AlertTriangle, Coins, Star } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Sheet, sheetBtn } from "../../components/Sheet";
import { AdminPanelProps } from "./adminShared";
import { useAdminPanelState } from "./useAdminPanelState";
import { OverviewTab } from "./tabs/OverviewTab";
import { UsersTab } from "./tabs/UsersTab";
import { HabitsTab } from "./tabs/HabitsTab";
import { FeedbackTab } from "./tabs/FeedbackTab";
import { AnalyticsTab } from "./tabs/AnalyticsTab";
import { MonitoringTab } from "./tabs/MonitoringTab";
import { HealthTab } from "./tabs/HealthTab";

export function AdminPanel(props: AdminPanelProps) {
  const s = useAdminPanelState(props);
  const { t, activeTab, setActiveTab, users, loading, error, efficiencyMap, bonusUserId, setBonusUserId, bonusCoins, setBonusCoins, bonusScore, setBonusScore, grantingBonus, bonusError, detailsUserId, setDetailsUserId, detailsLoading, detailsHabits, detailsCompleted, handleGrantBonus, tabs } = s;
  const detailsUser = detailsUserId ? users.find((x) => x.id === detailsUserId) : undefined;


  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={24} className="animate-spin" style={{ color: "var(--neon-green)" }} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl flex flex-col gap-5">
      <PageHeader title={t('admin_title')} subtitle={t('admin_subtitle')} />

      {error && (
        <p className="text-xs px-3 py-2.5 rounded-lg" style={{ color: "var(--coral-red)", background: "rgba(248,113,113,0.1)" }}>
          <AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}
        </p>
      )}

      {/* Tabs */}
      <div className="flex gap-1 rounded-xl p-1 overflow-x-auto" style={{ background: "rgba(255,255,255,0.05)" }}>
        {tabs.map((tb) => (
          <button
            key={tb.id}
            onClick={() => setActiveTab(tb.id)}
            className="shrink-0 flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all min-h-[44px] whitespace-nowrap"
            style={{
              background: activeTab === tb.id ? ("rgba(255,255,255,0.1)") : "transparent",
              color: activeTab === tb.id ? "var(--foreground)" : "var(--muted-foreground)",
              boxShadow: activeTab === tb.id ? "0 1px 4px rgba(0,0,0,0.1)" : "none",
            }}
          >
            <tb.icon size={13} /> {tb.label}
            {!!tb.badge && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-mono font-bold flex items-center justify-center">
                {tb.badge > 99 ? "99+" : tb.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {activeTab === "overview" && <OverviewTab s={s} />}

      {activeTab === "users" && <UsersTab s={s} />}

      {activeTab === "habits" && <HabitsTab s={s} />}

      {/* ── Bonus tanga/ball berish modali ── */}
      <Sheet
        open={!!bonusUserId}
        onClose={() => setBonusUserId(null)}
        variant="dialog"
        tone="neutral"
        icon={<Gift className="w-5 h-5 text-violet-400" />}
        title={t('admin_grant_bonus')}
        description={t('admin_bonus_hint')}
      >
        <div className="flex flex-col gap-3">
          <div>
            <label className="text-[11px] font-medium block mb-1" style={{ color: "var(--muted-foreground)" }}><Coins size={11} className="inline-block align-[-1px] mr-1" />{t('admin_bonus_coins')}</label>
            <input type="number" value={bonusCoins} onChange={(e) => setBonusCoins(e.target.value)}
              className="w-full h-11 px-3 rounded-xl text-sm font-mono outline-none"
              style={{ background: "rgba(255,255,255,0.05)", border: `1px solid rgba(255,255,255,0.1)`, color: "var(--foreground)" }} />
          </div>
          <div>
            <label className="text-[11px] font-medium block mb-1" style={{ color: "var(--muted-foreground)" }}><Star size={11} className="inline-block align-[-1px] mr-1" />{t('admin_bonus_score')}</label>
            <input type="number" value={bonusScore} onChange={(e) => setBonusScore(e.target.value)}
              className="w-full h-11 px-3 rounded-xl text-sm font-mono outline-none"
              style={{ background: "rgba(255,255,255,0.05)", border: `1px solid rgba(255,255,255,0.1)`, color: "var(--foreground)" }} />
          </div>
        </div>
        {bonusError && <p className="text-xs mt-2" style={{ color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{bonusError}</p>}
        <button
          onClick={handleGrantBonus}
          disabled={grantingBonus}
          className={`${sheetBtn.primary} mt-4`}
        >
          {grantingBonus ? <Loader2 size={15} className="animate-spin" /> : <Gift size={15} />}
          {t('admin_bonus_submit')}
        </button>
      </Sheet>

      {/* ── Foydalanuvchi tafsilotlari modali ── */}
      <Sheet
        open={!!detailsUser}
        onClose={() => setDetailsUserId(null)}
        variant="dialog"
        tone="neutral"
        icon={<Eye className="w-5 h-5 text-sky-400" />}
        title={detailsUser?.display_name}
      >
        {detailsUser && (detailsLoading ? (
          <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-emerald-400" /></div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {[
                { label: t('an_economy_coins'), value: `${detailsUser.coins || 0}` },
                { label: t('admin_col_score'), value: `${detailsUser.score || 0}` },
                { label: t('admin_col_efficiency'), value: `${efficiencyMap[detailsUser.id] ?? 0}%` },
              ].map((s) => (
                <div key={s.label} className="rounded-xl p-2.5 text-center" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid rgba(255,255,255,0.05)` }}>
                  <p className="text-sm font-bold font-mono" style={{ color: "var(--foreground)" }}>{s.value}</p>
                  <p className="text-[9px] mt-1" style={{ color: "var(--muted-foreground)" }}>{s.label}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] mb-2" style={{ color: "var(--muted-foreground)" }}>
              {t('admin_details_total_completed')}: <span className="font-mono" style={{ color: "var(--foreground)" }}>{detailsCompleted}</span>
            </p>
            <p className="text-xs font-semibold mb-2" style={{ color: "var(--foreground)" }}>{t('admin_details_active_habits')} (<span className="font-mono">{detailsHabits.length}</span>)</p>
            {detailsHabits.length === 0 ? (
              <p className="text-xs text-center py-4" style={{ color: "var(--muted-foreground)" }}>{t('admin_details_no_habits')}</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {detailsHabits.map((h) => (
                  <div key={h.id} className="flex items-center gap-2 px-2.5 py-2 rounded-lg" style={{ background: "rgba(255,255,255,0.03)" }}>
                    <span className="text-sm">{h.emoji}</span>
                    <span className="text-xs flex-1 truncate" style={{ color: "var(--foreground)" }}>{h.name}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${h.type === "negative" ? "bg-rose-400/[0.12] text-rose-400" : "bg-emerald-400/[0.12] text-emerald-400"}`}>
                      {h.type === "negative" ? t('an_habits_negative') : t('an_habits_positive')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        ))}
      </Sheet>

      {activeTab === "feedback" && <FeedbackTab s={s} />}

      {activeTab === "analytics" && <AnalyticsTab s={s} />}

      {activeTab === "monitoring" && <MonitoringTab s={s} />}

      {activeTab === "health" && <HealthTab s={s} />}
    </div>
  );
}
