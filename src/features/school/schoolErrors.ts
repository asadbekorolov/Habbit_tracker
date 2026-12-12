// Server xatolari -> i18n kalitlari (078)
const MAP: Record<string, string> = {
  too_many_attempts: 'school_err_attempts',
  school_full: 'school_err_full',
  institution_limit: 'school_err_limit',
  invalid_name: 'school_err_name',
  not_class: 'school_err_not_class',
  not_institution_member: 'school_err_access',
  not_institution_owner: 'school_err_access',
  not_allowed: 'school_err_access',
  teacher_class_limit: 'school_err_teacher_limit',
  not_group_admin: 'school_err_owner_only',
};

export function schoolErrKey(e: any): any {
  const msg = String(e?.message || "");
  const k = Object.keys(MAP).find((x) => msg.includes(x));
  return k ? MAP[k] : 'school_err_generic';
}
