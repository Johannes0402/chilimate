export const RECEIPT_MAX_BYTES = 4 * 1024 * 1024;
export const RECEIPT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;

export type ReceiptMime = (typeof RECEIPT_MIME_TYPES)[number];

export function isAllowedReceiptMime(mime: string): mime is ReceiptMime {
  return (RECEIPT_MIME_TYPES as readonly string[]).includes(mime);
}

export function mimeFromFilename(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".heic")) return "image/heic";
  if (lower.endsWith(".heif")) return "image/heif";
  return "";
}

function finalizeReceipt(filename: string, mime: string, buffer: Buffer) {
  const cleanName = filename.replace(/[\\/]/g, "_").trim().slice(0, 180) || "bewijs";
  const resolvedMime = (mime || mimeFromFilename(cleanName)).toLowerCase();

  if (!cleanName || !resolvedMime || !buffer.length) {
    return { error: "Factuur of bon (PDF/foto) is verplicht." as const };
  }
  if (!isAllowedReceiptMime(resolvedMime)) {
    return {
      error: "Alleen PDF of foto (JPG, PNG, WEBP) is toegestaan." as const,
    };
  }
  if (buffer.length > RECEIPT_MAX_BYTES) {
    return { error: "Bijlage mag maximaal 4 MB zijn." as const };
  }

  return {
    filename: cleanName,
    mime: resolvedMime,
    buffer,
    size: buffer.length,
  };
}

export function parseReceiptPayload(input: {
  filename?: unknown;
  mime?: unknown;
  data_base64?: unknown;
}) {
  const filename =
    typeof input.filename === "string" ? input.filename.trim().slice(0, 180) : "";
  const mime = typeof input.mime === "string" ? input.mime.trim().toLowerCase() : "";
  const raw =
    typeof input.data_base64 === "string" ? input.data_base64.trim() : "";

  if (!filename || !raw) {
    return { error: "Factuur of bon (PDF/foto) is verplicht." as const };
  }

  const base64 = raw.includes(",") ? raw.split(",").pop()!.trim() : raw;
  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64)) {
    return { error: "Ongeldige bijlage." as const };
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(base64, "base64");
  } catch {
    return { error: "Ongeldige bijlage." as const };
  }

  return finalizeReceipt(filename, mime, buffer);
}

export async function parseReceiptFile(file: File) {
  if (!(file instanceof File) || file.size <= 0) {
    return { error: "Factuur of bon (PDF/foto) is verplicht." as const };
  }
  if (file.size > RECEIPT_MAX_BYTES) {
    return { error: "Bijlage mag maximaal 4 MB zijn." as const };
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  return finalizeReceipt(file.name || "bewijs", file.type || "", buffer);
}
