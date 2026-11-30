// db/wearables.ts — personaj kiyimlari (060). Narx va egalik faqat serverda
// tekshiriladi: purchase_wearable tangani atomik yechadi va kiyimni darhol
// kiyadi; equip_wearable faqat sotib olingan kiyimni qo'yadi.

import { supabase } from '../supabase'
import { st } from '../../utils/serviceT'
import type { TKey } from '../../utils/i18n'
import {
  normalizeLoadout,
  normalizeWearablesState,
  type Loadout,
  type WearableId,
  type WearableSlot,
  type WearablesState,
} from '../../utils/wearables'

function wearableError(message: string | undefined, fallbackKey: TKey): Error {
  const msg = message || ''
  if (msg.includes('insufficient_coins')) return new Error(st('svc_insufficient_coins'))
  if (msg.includes('already_owned')) return new Error(st('svc_already_owned'))
  if (msg.includes('not_owned')) return new Error(st('svc_not_owned'))
  if (msg.includes('unknown_item')) return new Error(st('svc_unknown_item'))
  return new Error(st(fallbackKey))
}

export async function getMyWearables(): Promise<WearablesState> {
  const { data, error } = await supabase.rpc('get_my_wearables')
  if (error) throw error
  return normalizeWearablesState(data)
}

export async function purchaseWearable(itemId: WearableId): Promise<{ coins: number; loadout: Loadout }> {
  const { data, error } = await supabase.rpc('purchase_wearable', { p_item_id: itemId })
  if (error) throw wearableError(error.message, 'svc_purchase_error')
  const r = (data || {}) as { coins?: number; loadout?: unknown }
  return { coins: Number(r.coins ?? 0), loadout: normalizeLoadout(r.loadout) }
}

export async function equipWearable(slot: WearableSlot, itemId: WearableId | null): Promise<Loadout> {
  const { data, error } = await supabase.rpc('equip_wearable', { p_slot: slot, p_item_id: itemId })
  if (error) throw wearableError(error.message, 'svc_equip_error')
  return normalizeLoadout(data)
}
