// db/characterStats.ts — personaj kuchlari va soatlik skillar (062).
// Hisob va tanga yechish faqat serverda.
import { supabase } from '../supabase'
import { st } from '../../utils/serviceT'
import { normalizeStats, type CharacterStats } from '../../utils/characterStats'

export async function getCharacterStats(): Promise<CharacterStats> {
  const { data, error } = await supabase.rpc('get_character_stats')
  if (error) throw error
  return normalizeStats(data)
}

export async function purchaseSkill(skillId: string): Promise<{ coins: number; stats: CharacterStats }> {
  const { data, error } = await supabase.rpc('purchase_skill', { p_skill_id: skillId })
  if (error) {
    const msg = error.message || ''
    if (msg.includes('insufficient_coins')) throw new Error(st('svc_insufficient_coins'))
    if (msg.includes('skill_cap')) throw new Error(st('svc_skill_cap'))
    if (msg.includes('unknown_item')) throw new Error(st('svc_unknown_item'))
    throw new Error(st('svc_purchase_error'))
  }
  const r = (data || {}) as { coins?: number; stats?: unknown }
  return { coins: Number(r.coins ?? 0), stats: normalizeStats(r.stats) }
}
