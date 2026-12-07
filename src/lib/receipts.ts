export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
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

  if (!filename || !mime || !raw) {
    return { error: "Factuur of bon (PDF/foto) is verplicht." as const };
  }
  if (!isAllowedReceiptMime(mime)) {
    return {
      error: "Alleen PDF of foto (JPG, PNG, WEBP) is toegestaan." as const,
    };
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

  if (!buffer.length) {
    return { error: "Factuur of bon (PDF/foto) is verplicht." as const };
  }
  if (buffer.length > RECEIPT_MAX_BYTES) {
    return { error: "Bijlage mag maximaal 5 MB zijn." as const };
  }

  return {
    filename: filename.replace(/[\\/]/g, "_") || "bewijs",
    mime,
    buffer,
    size: buffer.length,
  };
}
