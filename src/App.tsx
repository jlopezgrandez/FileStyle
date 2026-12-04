import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  AppWindow,
  Archive,
  Camera,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  Fingerprint,
  FolderSearch,
  Globe,
  HardDrive,
  Info,
  Loader2,
  Moon,
  Music,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  UploadCloud,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { BentoCard } from "./components/BentoCard";
import { CopyValue } from "./components/CopyValue";
import { Sidebar } from "./components/Sidebar";
import { FileAnalysis, HashesResult, HistoryItem } from "./types/file";
import { buildTextReport } from "./utils/exportReport";

const HISTORY_STORAGE_KEY = "filestyle_history_v1";
const THEME_STORAGE_KEY = "filestyle_theme_v1";

function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved !== null) return saved === "dark";
    return true;
  });

  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [analysis, setAnalysis] = useState<FileAnalysis | null>(null);
  const [hashes, setHashes] = useState<HashesResult | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [loadingHashes, setLoadingHashes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light");
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignorar errores de cuota
    }
  }, [history]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const loadFile = useCallback(async (filePath: string) => {
    setError(null);
    setLoadingAnalysis(true);
    setHashes(null);

    try {
      const result = await invoke<FileAnalysis>("analyze_file", {
        path: filePath,
      });
      setAnalysis(result);
      setLoadingAnalysis(false);

      setHistory((prev) => {
        const filtered = prev.filter((item) => item.path !== result.path);
        const next: HistoryItem = {
          path: result.path,
          name: result.name,
          sizeFormatted: result.sizeFormatted,
          extension: result.extension,
          analyzedAt: new Date().toISOString(),
        };
        return [next, ...filtered].slice(0, 20);
      });

      setLoadingHashes(true);
      try {
        const hashResult = await invoke<HashesResult>("compute_hashes", {
          path: filePath,
        });
        setHashes(hashResult);
      } catch {
        setHashes(null);
      } finally {
        setLoadingHashes(false);
      }
    } catch (err) {
      setLoadingAnalysis(false);
      setError(typeof err === "string" ? err : "No se pudo analizar el archivo.");
    }
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    const setupDragDrop = async () => {
      try {
        const win = getCurrentWindow();
        unlisten = await win.onDragDropEvent((event) => {
          if (event.payload.type === "enter" || event.payload.type === "over") {
            setIsDragging(true);
          } else if (event.payload.type === "leave") {
            setIsDragging(false);
          } else if (event.payload.type === "drop") {
            setIsDragging(false);
            const paths = event.payload.paths;
            if (paths && paths.length > 0) {
              loadFile(paths[0]);
            }
          }
        });
      } catch {
        // Fuera de Tauri
      }
    };
    setupDragDrop();
    return () => {
      if (unlisten) unlisten();
    };
  }, [loadFile]);

  const handlePickFile = async () => {
    try {
      const selected = await open({
        multiple: false,
        title: "Selecciona un archivo para analizar",
      });
      if (typeof selected === "string") {
        loadFile(selected);
      }
    } catch (err) {
      setError(String(err));
    }
  };

  const handleOpenDefault = async () => {
    if (!analysis) return;
    try {
      await invoke("open_file_default", { path: analysis.path });
    } catch (err) {
      showToast(String(err));
    }
  };

  const handleOpenFolder = async () => {
    if (!analysis) return;
    try {
      await invoke("open_containing_folder", { path: analysis.path });
    } catch (err) {
      showToast(String(err));
    }
  };

  const handleExport = async (format: "json" | "txt") => {
    if (!analysis) return;
    try {
      const defaultName = `${analysis.stem}_informe.${format}`;
      const targetPath = await save({
        title:
          format === "json"
            ? "Exportar informe en JSON"
            : "Exportar informe en texto",
        defaultPath: defaultName,
        filters: [
          format === "json"
            ? { name: "Archivo JSON", extensions: ["json"] }
            : { name: "Archivo de texto", extensions: ["txt"] },
        ],
      });
      if (!targetPath) return;

      const content =
        format === "json"
          ? JSON.stringify({ ...analysis, hashes }, null, 2)
          : buildTextReport(analysis, hashes);

      await invoke("export_report", { path: targetPath, content });
      showToast(`Informe guardado correctamente (${format.toUpperCase()})`);
    } catch (err) {
      showToast(String(err));
    }
  };

  const activeAttributes = analysis
    ? [
        { key: "readOnly", label: "Solo lectura", active: analysis.attributes.readOnly },
        { key: "hidden", label: "Oculto", active: analysis.attributes.hidden },
        { key: "system", label: "Sistema", active: analysis.attributes.system },
        { key: "archive", label: "Archivo", active: analysis.attributes.archive },
        { key: "compressed", label: "Comprimido", active: analysis.attributes.compressed },
        { key: "encrypted", label: "Cifrado", active: analysis.attributes.encrypted },
        { key: "temporary", label: "Temporal", active: analysis.attributes.temporary },
        { key: "reparsePoint", label: "Enlace / Reparse", active: analysis.attributes.reparsePoint },
      ]
    : [];

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-gradient-to-br from-slate-100 via-indigo-50/40 to-slate-200 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/30 text-slate-900 dark:text-slate-100 transition-colors">
      <Sidebar
        history={history}
        currentPath={analysis?.path ?? null}
        onSelectHistory={loadFile}
        onClearHistory={() => setHistory([])}
        onPickFile={handlePickFile}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full relative overflow-hidden">
        {/* Barra superior */}
        <header className="h-16 shrink-0 px-6 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/50 dark:bg-slate-950/40 backdrop-blur-xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {analysis ? (
              <>
                {analysis.fileIconDataUrl ? (
                  <img
                    src={analysis.fileIconDataUrl}
                    alt=""
                    className="w-8 h-8 object-contain shrink-0 drop-shadow-sm"
                  />
                ) : (
                  <FileText className="w-7 h-7 text-indigo-500 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold truncate">
                      {analysis.name}
                    </h2>
                    {analysis.extension && (
                      <span className="px-2 py-0.5 text-[11px] font-semibold uppercase rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                        .{analysis.extension}
                      </span>
                    )}
                    {analysis.extensionMismatch && (
                      <span
                        title={`La cabecera interna parece corresponder a .${analysis.detectedExtension}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Extensión sospechosa
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {analysis.parentDir}
                  </p>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                <span>Arrastra un archivo o pulsa «Seleccionar archivo»</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {analysis && (
              <>
                <button
                  type="button"
                  onClick={handleOpenDefault}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-xs transition-all cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-indigo-500" />
                  Abrir
                </button>
                <button
                  type="button"
                  onClick={handleOpenFolder}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-xs transition-all cursor-pointer"
                >
                  <FolderSearch className="w-3.5 h-3.5 text-indigo-500" />
                  Ver carpeta
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("json")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-xs transition-all cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-500" />
                  JSON
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("txt")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-xs transition-all cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-sky-500" />
                  Texto
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
              className="p-2 rounded-xl bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition-all cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>
          </div>
        </header>

        {/* Contenido principal */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-5 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 flex items-center gap-3 text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loadingAnalysis ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-9 h-9 animate-spin text-indigo-500" />
              <p className="text-sm font-medium">Analizando archivo…</p>
            </div>
          ) : !analysis ? (
            <div className="h-full flex items-center justify-center">
              <button
                type="button"
                onClick={handlePickFile}
                className="group max-w-lg w-full rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-400 bg-white/60 dark:bg-slate-900/50 backdrop-blur-xl p-12 text-center transition-all hover:shadow-xl hover:shadow-indigo-500/5 cursor-pointer"
              >
                <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <UploadCloud className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-2">
                  Suelta cualquier archivo aquí
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-6">
                  Descubre al instante su tamaño real en disco, aplicación
                  predeterminada, huellas MD5/SHA-256, firma digital, metadatos
                  EXIF o de documentos y vista previa.
                </p>
                <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium shadow-md shadow-indigo-600/20 group-hover:bg-indigo-500 transition-colors">
                  Elegir archivo del equipo
                </span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 pb-8">
              {/* Tarjeta 1: Información básica y Windows */}
              <BentoCard
                title="Información básica y de Windows"
                icon={<HardDrive className="w-4 h-4" />}
                className="xl:col-span-2"
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8">
                  <div>
                    <CopyValue label="Nombre" value={analysis.name} />
                    <CopyValue label="Tipo en Windows" value={analysis.windowsTypeName} />
                    <CopyValue
                      label="Tamaño exacto"
                      value={`${analysis.sizeFormatted} (${analysis.sizeBytes.toLocaleString("es-ES")} B)`}
                    />
                    <CopyValue
                      label="Tamaño en disco"
                      value={`${analysis.sizeOnDiskFormatted} (${analysis.sizeOnDiskBytes.toLocaleString("es-ES")} B)`}
                    />
                  </div>
                  <div>
                    <CopyValue label="Creación" value={analysis.createdAt} />
                    <CopyValue label="Última modificación" value={analysis.modifiedAt} />
                    <CopyValue label="Último acceso" value={analysis.accessedAt} />
                    <CopyValue label="Ruta completa" value={analysis.path} mono truncate />
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-700/50">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                    Atributos de Windows
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeAttributes.map((attr) => (
                      <span
                        key={attr.key}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                          attr.active
                            ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/30"
                            : "bg-slate-200/50 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {attr.label}
                      </span>
                    ))}
                  </div>
                </div>
              </BentoCard>

              {/* Tarjeta 2: Aplicación predeterminada */}
              <BentoCard
                title="Aplicación predeterminada"
                icon={<AppWindow className="w-4 h-4" />}
              >
                {analysis.defaultApp &&
                (analysis.defaultApp.name || analysis.defaultApp.executable) ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/60">
                      {analysis.defaultApp.iconDataUrl ? (
                        <img
                          src={analysis.defaultApp.iconDataUrl}
                          alt=""
                          className="w-10 h-10 object-contain shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/15 flex items-center justify-center text-indigo-500 shrink-0">
                          <AppWindow className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                          {analysis.defaultApp.name ?? "Aplicación asociada"}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Programa predeterminado en Windows
                        </div>
                      </div>
                    </div>
                    <CopyValue
                      label="Ejecutable"
                      value={analysis.defaultApp.executable}
                      mono
                      truncate
                    />
                  </div>
                ) : (
                  <div className="flex-1 flex items-center justify-center py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                    Windows no tiene ninguna aplicación predeterminada asignada
                    para este tipo de archivo.
                  </div>
                )}
              </BentoCard>

              {/* Tarjeta 3: Huellas digitales */}
              <BentoCard
                title="Huellas digitales (Hashes)"
                icon={<Fingerprint className="w-4 h-4" />}
                badge={
                  loadingHashes ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-indigo-500 font-medium">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Calculando…
                    </span>
                  ) : hashes ? (
                    <span className="text-[11px] text-slate-400">
                      {hashes.elapsedMs} ms
                    </span>
                  ) : null
                }
              >
                {hashes ? (
                  <div>
                    <CopyValue label="MD5" value={hashes.md5} mono truncate />
                    <CopyValue label="SHA-1" value={hashes.sha1} mono truncate />
                    <CopyValue label="SHA-256" value={hashes.sha256} mono truncate />
                  </div>
                ) : (
                  <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                    {loadingHashes
                      ? "Calculando sumas de verificación en segundo plano…"
                      : "No se pudieron calcular las huellas digitales."}
                  </div>
                )}
              </BentoCard>

              {/* Tarjeta 4: Seguridad y origen */}
              <BentoCard
                title="Seguridad y origen"
                icon={<ShieldCheck className="w-4 h-4" />}
              >
                <div className="space-y-3">
                  {/* Zona de Internet */}
                  <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/60">
                    <div className="flex items-center gap-2 text-xs font-semibold mb-1">
                      <Globe className="w-3.5 h-3.5 text-sky-500" />
                      <span>Origen de descarga</span>
                    </div>
                    {analysis.zoneInfo ? (
                      <div className="space-y-1">
                        <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                          {analysis.zoneInfo.zoneLabel}
                        </div>
                        <CopyValue
                          label="URL origen"
                          value={analysis.zoneInfo.hostUrl}
                          mono
                          truncate
                        />
                        <CopyValue
                          label="Referrer"
                          value={analysis.zoneInfo.referrerUrl}
                          mono
                          truncate
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Sin marca de descarga de Internet (archivo local).
                      </p>
                    )}
                  </div>

                  {/* Firma digital */}
                  <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/60">
                    <div className="flex items-center gap-2 text-xs font-semibold mb-1">
                      {analysis.signature?.isValid ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>Firma digital (Authenticode)</span>
                    </div>
                    {analysis.signature ? (
                      <div>
                        <CopyValue label="Estado" value={analysis.signature.status} />
                        <CopyValue label="Firmante" value={analysis.signature.signer} truncate />
                        <CopyValue label="Emisor" value={analysis.signature.issuer} truncate />
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Este tipo de archivo no utiliza firma digital ejecutable.
                      </p>
                    )}
                  </div>
                </div>
              </BentoCard>

              {/* Tarjeta 5: Inspector técnico */}
              <BentoCard
                title="Inspector técnico"
                icon={<Cpu className="w-4 h-4" />}
              >
                <CopyValue label="Tipo MIME real" value={analysis.mimeType} mono />
                <CopyValue
                  label="Extensión detectada"
                  value={
                    analysis.detectedExtension
                      ? `.${analysis.detectedExtension}`
                      : "Desconocida"
                  }
                />
                <CopyValue
                  label="Coincidencia"
                  value={
                    analysis.extensionMismatch
                      ? "No coincide con la extensión"
                      : "Coincide o es compatible"
                  }
                />
                <CopyValue
                  label="Cabecera (Hex)"
                  value={analysis.headerHex}
                  mono
                />
              </BentoCard>

              {/* Tarjeta condicional: Imagen / EXIF */}
              {analysis.imageMeta && (
                <BentoCard
                  title="Metadatos de imagen (EXIF)"
                  icon={<Camera className="w-4 h-4" />}
                >
                  <CopyValue
                    label="Dimensiones"
                    value={`${analysis.imageMeta.width} × ${analysis.imageMeta.height} px (${analysis.imageMeta.megapixels})`}
                  />
                  <CopyValue
                    label="Relación de aspecto"
                    value={analysis.imageMeta.aspectRatio}
                  />
                  <CopyValue label="Marca cámara" value={analysis.imageMeta.cameraMake} />
                  <CopyValue label="Modelo cámara" value={analysis.imageMeta.cameraModel} />
                  <CopyValue label="Fecha captura" value={analysis.imageMeta.dateTaken} />
                  <CopyValue label="Exposición" value={analysis.imageMeta.exposureTime} />
                  <CopyValue label="Apertura" value={analysis.imageMeta.fNumber} />
                  <CopyValue label="ISO" value={analysis.imageMeta.iso} />
                  <CopyValue label="Distancia focal" value={analysis.imageMeta.focalLength} />
                  <CopyValue label="Ubicación GPS" value={analysis.imageMeta.gpsCoords} mono />
                </BentoCard>
              )}

              {/* Tarjeta condicional: Audio */}
              {analysis.audioMeta && (
                <BentoCard
                  title="Metadatos de audio"
                  icon={<Music className="w-4 h-4" />}
                >
                  <CopyValue label="Formato" value={analysis.audioMeta.format} />
                  <CopyValue label="Duración" value={analysis.audioMeta.durationFormatted} />
                  <CopyValue
                    label="Bitrate"
                    value={
                      analysis.audioMeta.bitrateKbps
                        ? `${analysis.audioMeta.bitrateKbps} kbps`
                        : null
                    }
                  />
                  <CopyValue
                    label="Frecuencia"
                    value={
                      analysis.audioMeta.sampleRateHz
                        ? `${analysis.audioMeta.sampleRateHz} Hz`
                        : null
                    }
                  />
                  <CopyValue label="Canales" value={analysis.audioMeta.channels} />
                  <CopyValue label="Título" value={analysis.audioMeta.title} />
                  <CopyValue label="Artista" value={analysis.audioMeta.artist} />
                  <CopyValue label="Álbum" value={analysis.audioMeta.album} />
                  <CopyValue label="Año" value={analysis.audioMeta.year} />
                </BentoCard>
              )}

              {/* Tarjeta condicional: Documento */}
              {analysis.documentMeta && (
                <BentoCard
                  title="Metadatos del documento"
                  icon={<Info className="w-4 h-4" />}
                >
                  <CopyValue label="Tipo" value={analysis.documentMeta.docType} />
                  <CopyValue label="Páginas" value={analysis.documentMeta.pageCount} />
                  <CopyValue label="Título" value={analysis.documentMeta.title} />
                  <CopyValue label="Autor" value={analysis.documentMeta.author} />
                  <CopyValue label="Asunto" value={analysis.documentMeta.subject} />
                  <CopyValue label="Programa creador" value={analysis.documentMeta.creatorApp} />
                  <CopyValue label="Versión PDF" value={analysis.documentMeta.pdfVersion} />
                </BentoCard>
              )}

              {/* Tarjeta condicional: Comprimido */}
              {analysis.archiveMeta && (
                <BentoCard
                  title="Archivo comprimido"
                  icon={<Archive className="w-4 h-4" />}
                >
                  <CopyValue label="Formato" value={analysis.archiveMeta.format} />
                  <CopyValue label="Elementos dentro" value={analysis.archiveMeta.entryCount} />
                  <CopyValue
                    label="Tamaño descomprimido"
                    value={analysis.archiveMeta.uncompressedFormatted}
                  />
                </BentoCard>
              )}

              {/* Tarjeta condicional: Vista previa */}
              {analysis.preview && (
                <BentoCard
                  title="Vista previa rápida"
                  icon={
                    analysis.preview.kind === "image" ? (
                      <Eye className="w-4 h-4" />
                    ) : (
                      <FileCode2 className="w-4 h-4" />
                    )
                  }
                  badge={
                    analysis.preview.encoding ? (
                      <span className="text-[11px] text-slate-400">
                        {analysis.preview.encoding}
                        {analysis.preview.totalLines
                          ? ` · ${analysis.preview.totalLines} líneas`
                          : ""}
                      </span>
                    ) : null
                  }
                  className="md:col-span-2 xl:col-span-3"
                >
                  {analysis.preview.kind === "image" && analysis.preview.dataUrl ? (
                    <div className="flex items-center justify-center rounded-xl bg-slate-100/80 dark:bg-slate-950/60 p-4 max-h-96 overflow-hidden">
                      <img
                        src={analysis.preview.dataUrl}
                        alt={analysis.name}
                        className="max-h-80 max-w-full object-contain rounded-lg shadow-sm"
                      />
                    </div>
                  ) : analysis.preview.textExcerpt !== null ? (
                    <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-80 leading-relaxed">
                      {analysis.preview.textExcerpt}
                    </pre>
                  ) : null}
                </BentoCard>
              )}
            </div>
          )}
        </div>

        {/* Overlay de arrastrar y soltar */}
        {isDragging && (
          <div className="absolute inset-0 z-50 bg-indigo-600/20 dark:bg-indigo-950/60 backdrop-blur-sm flex items-center justify-center p-8 pointer-events-none">
            <div className="rounded-3xl border-2 border-dashed border-indigo-400 bg-white/90 dark:bg-slate-900/90 px-12 py-10 text-center shadow-2xl">
              <UploadCloud className="w-12 h-12 text-indigo-500 mx-auto mb-3 animate-bounce" />
              <p className="text-lg font-bold text-slate-800 dark:text-white">
                Suelta el archivo para analizarlo
              </p>
            </div>
          </div>
        )}

        {/* Toast de notificación */}
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-xl">
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
