import { CalendarX2 } from "lucide-react";

interface EmptyStateProps {
  title: string;
  subtitle?: string;
  icon?: React.ElementType;
}

export function EmptyState({ title, subtitle, icon: Icon = CalendarX2 }: EmptyStateProps) {
  return (
    <div className="card-surface flex flex-col items-center justify-center p-6 text-center my-3">
      <div className="w-12 h-12 rounded-full bg-white/[0.05] flex items-center justify-center mb-2.5 text-slate-400">
        <Icon className="w-6 h-6 stroke-[1.6]"/>
      </div>
      <p className="text-sm font-semibold text-slate-200">{title}</p>
      {subtitle && (
        <span className="text-xs text-slate-400 mt-0.5 leading-relaxed">
          {subtitle}
        </span>
      )}
    </div>
  );
}
