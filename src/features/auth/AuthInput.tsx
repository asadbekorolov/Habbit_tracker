// Kirish/ro'yxatdan o'tish va parolni tiklash sahifalari uchun umumiy input
// (chapda belgi, parol uchun ko'rsatish/yashirish tugmasi).
import { useId } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLang } from "../../store/LangContext";

export const InputField = ({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  icon: Icon,
  isPassword = false,
  showPassword = false,
  onTogglePassword = () => {},
  autoFocus = false,
  hint,
  autoComplete,
  inputMode,
}: any) => {
  const { t } = useLang();
  const id = useId();
  return (
  <div className="relative mb-3.5 w-full">
    <div className="flex items-center justify-between mb-1.5 px-0.5">
      <label htmlFor={id} className="text-xs font-semibold text-slate-700 dark:text-slate-300">
        {label}
      </label>
      {hint && <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">{hint}</span>}
    </div>
    <div className="relative flex items-center group">
      {Icon && (
        <div className="absolute left-3.5 text-slate-400 dark:text-slate-500 group-focus-within:text-emerald-500 transition-colors pointer-events-none z-10">
          <Icon size={18} />
        </div>
      )}
      <input
        id={id}
        type={isPassword ? (showPassword ? "text" : "password") : type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        autoCapitalize={type === "email" || isPassword ? "none" : undefined}
        spellCheck={type === "email" || isPassword ? false : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={`w-full py-3.5 ${Icon ? "pl-11" : "pl-4"} ${isPassword ? "pr-11" : "pr-4"} text-sm font-medium rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-emerald-500/60 focus:ring-4 focus:ring-emerald-500/10 transition-all shadow-sm`}
      />
      {isPassword && (
        <button
          type="button"
          onClick={onTogglePassword}
          aria-label={showPassword ? t("auth_hide_password") : t("auth_show_password")}
          aria-pressed={showPassword}
          className="absolute right-1 w-10 h-10 flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-white transition-colors rounded-lg"
        >
          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      )}
    </div>
  </div>
);
};
