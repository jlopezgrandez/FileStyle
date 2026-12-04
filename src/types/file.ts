export interface DefaultAppInfo {
  name: string | null;
  executable: string | null;
  iconDataUrl: string | null;
}

export interface FileAttributesInfo {
  readOnly: boolean;
  hidden: boolean;
  system: boolean;
  archive: boolean;
  compressed: boolean;
  encrypted: boolean;
  temporary: boolean;
  reparsePoint: boolean;
}

export interface ZoneInfo {
  zoneId: number;
  zoneLabel: string;
  referrerUrl: string | null;
  hostUrl: string | null;
}

export interface SignatureInfo {
  status: string;
  isValid: boolean;
  signer: string | null;
  issuer: string | null;
  message: string | null;
}

export interface ImageMeta {
  width: number;
  height: number;
  megapixels: string;
  aspectRatio: string;
  cameraMake: string | null;
  cameraModel: string | null;
  dateTaken: string | null;
  exposureTime: string | null;
  fNumber: string | null;
  iso: string | null;
  focalLength: string | null;
  orientation: string | null;
  gpsCoords: string | null;
}

export interface AudioMeta {
  durationSeconds: number;
  durationFormatted: string;
  format: string;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  channels: number | null;
  title: string | null;
  artist: string | null;
  album: string | null;
  year: number | null;
}

export interface DocumentMeta {
  docType: string;
  pageCount: number | null;
  title: string | null;
  author: string | null;
  subject: string | null;
  creatorApp: string | null;
  pdfVersion: string | null;
}

export interface ArchiveMeta {
  format: string;
  entryCount: number;
  uncompressedBytes: number;
  uncompressedFormatted: string;
}

export interface PreviewInfo {
  kind: "image" | "text";
  dataUrl: string | null;
  textExcerpt: string | null;
  totalLines: number | null;
  encoding: string | null;
}

export interface FileAnalysis {
  path: string;
  name: string;
  stem: string;
  extension: string;
  parentDir: string;
  sizeBytes: number;
  sizeFormatted: string;
  sizeOnDiskBytes: number;
  sizeOnDiskFormatted: string;
  createdAt: string | null;
  modifiedAt: string | null;
  accessedAt: string | null;
  isReadonly: boolean;
  isSymlink: boolean;
  windowsTypeName: string;
  mimeType: string;
  detectedExtension: string | null;
  extensionMismatch: boolean;
  headerHex: string;
  defaultApp: DefaultAppInfo | null;
  fileIconDataUrl: string | null;
  attributes: FileAttributesInfo;
  zoneInfo: ZoneInfo | null;
  signature: SignatureInfo | null;
  imageMeta: ImageMeta | null;
  audioMeta: AudioMeta | null;
  documentMeta: DocumentMeta | null;
  archiveMeta: ArchiveMeta | null;
  preview: PreviewInfo | null;
}

export interface HashesResult {
  md5: string;
  sha1: string;
  sha256: string;
  elapsedMs: number;
}

export interface HistoryItem {
  path: string;
  name: string;
  sizeFormatted: string;
  extension: string;
  analyzedAt: string;
}
