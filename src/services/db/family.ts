// db/family.ts — Ota-ona ko'rinishi (077): rozilik kodi, ulanish, farzand hisoboti.
import { supabase } from '../supabase'
import type { ChildReport } from '../../utils/guardianReport'

export type FamilyPerson = { link_id: string; user_id: string; name: string; avatar_color?: string | null; avatar_url?: string | null; since: string }
export type FamilyLinks = { children: FamilyPerson[]; guardians: FamilyPerson[] }

export async function getMyFamilyLinks(): Promise<FamilyLinks> {
  const { data, error } = await supabase.rpc('my_guardian_links')
  if (error) throw error
  return { children: (data as any)?.children || [], guardians: (data as any)?.guardians || [] }
}

/** O'quvchi: yangi bir martalik kod (48 soat); eski kodlar bekor bo'ladi */
export async function createGuardianInvite(): Promise<{ code: string; expires_at: string }> {
  const { data, error } = await supabase.rpc('create_guardian_invite')
  if (error) throw error
  return data as any
}

/** Ota-ona: kodni kiritadi */
export async function acceptGuardianInvite(code: string): Promise<{ status: 'linked' | 'invalid' | 'self'; student_id?: string }> {
  const { data, error } = await supabase.rpc('accept_guardian_invite', { p_code: code })
  if (error) throw error
  return data as any
}

export async function removeGuardianLink(linkId: string) {
  const { error } = await supabase.rpc('remove_guardian_link', { p_link_id: linkId })
  if (error) throw error
}

export async function getChildReport(studentId: string, days = 14): Promise<ChildReport> {
  const { data, error } = await supabase.rpc('guardian_child_report', { p_student_id: studentId, p_days: days })
  if (error) throw error
  return data as ChildReport
}
