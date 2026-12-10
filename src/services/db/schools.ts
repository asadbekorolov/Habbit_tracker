// db/schools.ts — Muassasa qatlami (078): maktab, kod, sinfni ulash, reyting.
import { supabase } from '../supabase'
import type { SchoolClassRow } from '../../utils/schoolRanking'

export type SchoolInfo = { id: string; name: string; is_owner: boolean; code: string | null; classes: number }
export type SchoolOverview = { id: string; name: string; is_owner: boolean; code: string | null; from: string; today: string; classes: SchoolClassRow[] }

export async function getMySchools(): Promise<SchoolInfo[]> {
  const { data, error } = await supabase.rpc('my_institutions')
  if (error) throw error
  return ((data as any[]) || []).map((s) => ({ ...s, classes: Number(s.classes) || 0 }))
}

export async function createSchool(name: string): Promise<{ id: string; name: string; code: string }> {
  const { data, error } = await supabase.rpc('create_institution', { p_name: name })
  if (error) throw error
  return data as any
}

export async function renameSchool(id: string, name: string) {
  const { error } = await supabase.rpc('rename_institution', { p_id: id, p_name: name })
  if (error) throw error
}

export async function resetSchoolCode(id: string): Promise<string> {
  const { data, error } = await supabase.rpc('reset_institution_code', { p_id: id })
  if (error) throw error
  return (data as any).code
}

export async function deleteSchool(id: string) {
  const { error } = await supabase.rpc('delete_institution', { p_id: id })
  if (error) throw error
}

export async function getSchoolOverview(id: string, days: number): Promise<SchoolOverview> {
  const { data, error } = await supabase.rpc('institution_overview', { p_id: id, p_days: days })
  if (error) throw error
  return data as SchoolOverview
}

export async function getGroupSchool(groupId: string): Promise<{ id: string; name: string } | null> {
  const { data, error } = await supabase.rpc('group_institution', { p_group_id: groupId })
  if (error) throw error
  return (data as any) || null
}

export async function attachClassToSchool(groupId: string, code: string): Promise<{ status: 'attached' | 'invalid'; institution?: { id: string; name: string } }> {
  const { data, error } = await supabase.rpc('attach_class_to_institution', { p_group_id: groupId, p_code: code })
  if (error) throw error
  return data as any
}

export async function detachClassFromSchool(groupId: string) {
  const { error } = await supabase.rpc('detach_class_from_institution', { p_group_id: groupId })
  if (error) throw error
}
