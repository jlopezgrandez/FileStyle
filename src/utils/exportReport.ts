import { FileAnalysis, HashesResult } from "../types/file";

export function buildTextReport(
  data: FileAnalysis,
  hashes: HashesResult | null
): string {
  const lines: string[] = [
    `INFORME DE ARCHIVO — FileStyle`,
    `========================================`,
    `Nombre: ${data.name}`,
    `Ruta: ${data.path}`,
    `Tipo (Windows): ${data.windowsTypeName}`,
    `Tipo MIME real: ${data.mimeType}`,
    `Tamaño exacto: ${data.sizeFormatted} (${data.sizeBytes.toLocaleString("es-ES")} bytes)`,
    `Tamaño en disco: ${data.sizeOnDiskFormatted} (${data.sizeOnDiskBytes.toLocaleString("es-ES")} bytes)`,
    ``,
    `FECHAS`,
    `------`,
    `Creación: ${data.createdAt ?? "No disponible"}`,
    `Última modificación: ${data.modifiedAt ?? "No disponible"}`,
    `Último acceso: ${data.accessedAt ?? "No disponible"}`,
    ``,
    `APLICACIÓN PREDETERMINADA`,
    `-------------------------`,
    `Nombre: ${data.defaultApp?.name ?? "Sin aplicación asignada"}`,
    `Ejecutable: ${data.defaultApp?.executable ?? "No disponible"}`,
  ];

  if (hashes) {
    lines.push(
      ``,
      `HUELLAS DIGITALES`,
      `-----------------`,
      `MD5:    ${hashes.md5}`,
      `SHA-1:  ${hashes.sha1}`,
      `SHA-256:${hashes.sha256}`
    );
  }

  if (data.zoneInfo) {
    lines.push(
      ``,
      `ORIGEN DE INTERNET`,
      `------------------`,
      `Zona: ${data.zoneInfo.zoneLabel}`,
      `URL origen: ${data.zoneInfo.hostUrl ?? "No disponible"}`,
      `Referrer: ${data.zoneInfo.referrerUrl ?? "No disponible"}`
    );
  }

  if (data.signature) {
    lines.push(
      ``,
      `FIRMA DIGITAL`,
      `-------------`,
      `Estado: ${data.signature.status}`,
      `Firmante: ${data.signature.signer ?? "Ninguno"}`,
      `Emisor: ${data.signature.issuer ?? "Ninguno"}`
    );
  }

  return lines.join("\n");
}
