import { Check, Copy } from "lucide-react";
import { useState } from "react";

interface CopyValueProps {
  label: string;
  value: string | number | null | undefined;
  mono?: boolean;
  truncate?: boolean;
}

export function CopyValue({
  label,
  value,
  mono = false,
  truncate = false,
}: CopyValueProps) {
  const [copied, setCopied] = useState(false);

  if (value === null || value === undefined || value === "") {
    return null;
  }

  const text = String(value);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignorar si el portapapeles no está disponible
    }
  };

  return (
    <div className="group flex flex-col gap-1 py-2.5 border-b border-slate-200/60 dark:border-slate-700/50 last:border-b-0 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          title="Copiar dato"
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity p-1 -my-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
      <span
        title={text}
        className={`text-sm text-slate-800 dark:text-slate-100 leading-snug min-w-0 ${
          mono ? "font-mono text-xs" : "font-medium"
        } ${truncate ? "truncate block" : "break-words"}`}
      >
        {text}
      </span>
    </div>
  );
}
