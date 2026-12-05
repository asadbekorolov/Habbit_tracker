// Do'kon — "Kiyimlar" bo'limi (060). Tepada jonli personaj: kiyim kiyilsa,
// yechilsa yoki "Sinab ko'rish" bosilsa darhol o'zgaradi. Sotib olish va
// kiyish serverda (purchase_wearable / equip_wearable), kesh optimistik.
import { useState } from "react";
import { toast } from "sonner";
import { Check, Coins, Eye, Loader2, RotateCcw, Shirt, X } from "lucide-react";
import type { Profile } from "../../services/supabase";
import { useLang } from "../../store/LangContext";
import { useCharacterAvatar } from "../../hooks/useCharacterAvatar";
import { useWearableActions, useWearables } from "../../hooks/useWearables";
import { IdrokCharacter2D, SLOT_VIEWBOX } from "../../components/character/IdrokCharacter2D";
import {
  SLOT_LABEL_KEY,
  WEARABLE_SLOTS,
  WEARABLES,
  withSlot,
  type WearableId,
  type WearableItem,
  type WearableSlot,
} from "../../utils/wearables";

export interface WardrobeSectionProps {
  profile: Profile;
  /** Do'konning umumiy tasdiqlash oynasi (balans tekshiruvi bilan) */
  confirmBuy: (item: { id: string; name: string; price: number }, action: () => Promise<void>) => void;
  onCoinsChange: (coins: number) => void;
}

export function WardrobeSection({ profile, confirmBuy, onCoinsChange }: WardrobeSectionProps) {
  const { t } = useLang();
  const look = useCharacterAvatar({ profile });
  const { owned } = useWearables(profile.id);
  const { purchase, equip } = useWearableActions(profile.id);

  const [slot, setSlot] = useState<WearableSlot>("top");
  const [tryOn, setTryOn] = useState<WearableItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const preview = tryOn ? withSlot(look.loadout, tryOn.slot, tryOn.id) : look.loadout;
  const items = WEARABLES.filter((w) => w.slot === slot);

  async function handleEquip(item: WearableItem) {
    const next: WearableId | null = look.loadout[item.slot] === item.id ? null : item.id;
    setBusy(item.id);
    setTryOn(null);
    try {
      await equip(item.slot, next);
      toast.success(next ? t("wear_equipped_toast") : t("wear_removed_toast"));
    } catch (e: any) {
      toast.error(e?.message || t("ep_error"));
    } finally {
      setBusy(null);
    }
  }

  function handleBuy(item: WearableItem) {
    const name = t(item.nameKey);
    confirmBuy({ id: item.id, name, price: item.price }, async () => {
      setBusy(item.id);
      try {
        const coins = await purchase(item.id);
        onCoinsChange(coins);
        setTryOn(null);
        toast.success(t("wear_bought_toast").replace("{name}", name));
      } catch (e: any) {
        toast.error(e?.message || t("store_purchase_error"));
      } finally {
        setBusy(null);
      }
    });
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <Shirt className="w-4 h-4 text-emerald-400" />
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">{t("wear_section_title")}</h3>
      </div>

      {/* Jonli personaj */}
      <div className="relative h-64 rounded-3xl overflow-hidden border border-emerald-500/20 mb-3" style={{ background: "var(--app-bg)" }}>
        <IdrokCharacter2D
          gender={look.gender}
          bodyTier={look.bodyTier}
          loadout={preview}
          pose="idle"
          className="absolute inset-0 w-full h-full"
        />
        {tryOn && (
          <div className="absolute right-3 top-3 flex flex-col items-end gap-1.5">
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-[10px] font-bold text-amber-300">
              {t("wear_trying_on")}
            </span>
            <button
              type="button"
              onClick={() => setTryOn(null)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/80 border border-slate-700 text-[10px] font-semibold text-slate-200 active:scale-95"
            >
              <RotateCcw className="w-3 h-3" /> {t("wear_try_reset")}
            </button>
          </div>
        )}
      </div>

      {/* Hozir kiyilgan (yoki sinab ko'rilayotgan) to'plam */}
      <div className="grid grid-cols-2 gap-1.5 mb-3">
        {WEARABLE_SLOTS.map((s) => {
          const w = WEARABLES.find((x) => x.id === preview[s]);
          return (
            <div key={s} className="px-2.5 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">{t(SLOT_LABEL_KEY[s])}</p>
              <p className={`text-[11px] font-semibold truncate ${w ? "text-emerald-300" : "text-slate-400"}`}>{w ? t(w.nameKey) : t("wear_base_outfit")}</p>
            </div>
          );
        })}
      </div>

      {/* Slotlar */}
      <div role="tablist" className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-900/80 border border-slate-800 mb-3">
        {WEARABLE_SLOTS.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={slot === s}
            onClick={() => setSlot(s)}
            className={`py-2 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap ${
              slot === s ? "bg-slate-800 text-emerald-400 border border-slate-700 shadow-md" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {t(SLOT_LABEL_KEY[s])}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {items.map((item) => {
          const isOwned = owned.includes(item.id);
          const isEquipped = look.loadout[item.slot] === item.id;
          const isTrying = tryOn?.id === item.id;
          const isBusy = busy === item.id;
          return (
            <div
              key={item.id}
              className={`p-3 rounded-2xl border flex flex-col transition-all ${
                isEquipped ? "bg-emerald-500/10 border-emerald-500/40" : "bg-slate-900/80 border-slate-800/80"
              }`}
            >
              <button
                type="button"
                onClick={() => setTryOn(isTrying ? null : item)}
                aria-label={t("wear_try_on")}
                className={`relative h-24 rounded-xl overflow-hidden border ${isTrying ? "border-amber-400/60" : "border-slate-800"}`}
                style={{ background: "radial-gradient(circle at 50% 60%, rgb(var(--brand-rgb)/0.16), var(--app-bg) 75%)" }}
              >
                <IdrokCharacter2D
                  gender={look.gender}
                  bodyTier={look.bodyTier}
                  loadout={withSlot(look.loadout, item.slot, item.id)}
                  pose="idle"
                  viewBox={SLOT_VIEWBOX[item.slot]}
                  aura={false}
                  animate={false}
                  className="absolute inset-0 w-full h-full"
                />
                {!isOwned && (
                  <span className="absolute right-1.5 bottom-1.5 w-6 h-6 rounded-lg bg-slate-950/80 border border-slate-700 flex items-center justify-center text-slate-300">
                    <Eye className="w-3.5 h-3.5" />
                  </span>
                )}
              </button>

              <p className="text-xs font-bold text-white mt-2.5 leading-tight">{t(item.nameKey)}</p>
              <p className="text-[10px] text-slate-400 leading-snug mt-0.5 mb-2.5 flex-1">{t(item.descKey)}</p>

              {isOwned ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleEquip(item)}
                  className={`w-full h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-60 ${
                    isEquipped ? "bg-slate-800 text-slate-200 border border-slate-700" : "bg-emerald-500 text-slate-950"
                  }`}
                >
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : isEquipped ? <><X className="w-3.5 h-3.5" /> {t("wear_unequip")}</> : <><Check className="w-3.5 h-3.5" /> {t("wear_equip")}</>}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleBuy(item)}
                  className="w-full h-9 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-60"
                >
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Coins className="w-3.5 h-3.5" /> <span className="font-mono">{item.price}</span> · {t("shop_buy")}</>}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[10px] text-slate-500 mt-3 text-center">{t("wear_forever_note")}</p>
    </div>
  );
}
