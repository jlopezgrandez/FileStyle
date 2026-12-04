import { Clock, FileText, FolderOpen, Trash2 } from "lucide-react";
import { HistoryItem } from "../types/file";

interface SidebarProps {
  history: HistoryItem[];
  currentPath: string | null;
  onSelectHistory: (path: string) => void;
  onClearHistory: () => void;
  onPickFile: () => void;
}

export function Sidebar({
  history,
  currentPath,
  onSelectHistory,
  onClearHistory,
  onPickFile,
}: SidebarProps) {
  return (
    <aside className="w-72 shrink-0 border-r border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-slate-950/60 backdrop-blur-xl flex flex-col h-full">
      <div className="p-5 border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white font-bold text-sm shadow-md shadow-indigo-500/25">
            FS
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white leading-none">
              FileStyle
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Inspector de archivos
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onPickFile}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.99] text-white text-sm font-medium shadow-sm shadow-indigo-600/20 transition-all cursor-pointer"
        >
          <FolderOpen className="w-4 h-4" />
          Seleccionar archivo
        </button>
      </div>

      <div className="flex items-center justify-between px-5 pt-4 pb-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          <Clock className="w-3.5 h-3.5" />
          Recientes
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            title="Vaciar historial"
            className="text-xs text-slate-400 hover:text-rose-500 transition-colors flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Limpiar
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
        {history.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
              Los archivos que analices aparecerán aquí para acceder rápido.
            </p>
          </div>
        ) : (
          history.map((item) => {
            const isActive = item.path === currentPath;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => onSelectHistory(item.path)}
                title={item.path}
                className={`w-full text-left px-3 py-2.5 rounded-xl transition-all flex items-start gap-2.5 cursor-pointer ${
                  isActive
                    ? "bg-indigo-500/12 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/30"
                    : "hover:bg-slate-200/60 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                }`}
              >
                <FileText className="w-4 h-4 mt-0.5 shrink-0 opacity-70" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{item.name}</div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                    <span>{item.sizeFormatted}</span>
                    <span className="uppercase">{item.extension || "archivo"}</span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
