import { ReactNode } from "react";

interface BentoCardProps {
  title: string;
  icon: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function BentoCard({
  title,
  icon,
  badge,
  children,
  className = "",
}: BentoCardProps) {
  return (
    <section
      className={`rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/65 backdrop-blur-xl shadow-sm hover:shadow-md transition-shadow p-5 flex flex-col ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
            {icon}
          </div>
          <h2 className="text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100 truncate">
            {title}
          </h2>
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>
      <div className="flex-1 flex flex-col justify-start">{children}</div>
    </section>
  );
}
