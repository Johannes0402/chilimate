"use client";

import { RECEIPT_MAX_BYTES } from "@/lib/receipts";

/** Stored vault files stay within the same 4 MB hosting limit as receipts. */
export const VAULT_STORED_MAX_BYTES = RECEIPT_MAX_BYTES;
/** Phone photos may be larger; they are shrunk in the browser before upload. */
export const VAULT_PHOTO_MAX_BYTES = 25 * 1024 * 1024;
const START_EDGE = 3200;
const MIN_EDGE = 1400;

function isPdf(file: File) {
  return (
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );
}

function isHeicLike(file: File) {
  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  return (
    type.includes("heic") ||
    type.includes("heif") ||
    name.endsWith(".heic") ||
    name.endsWith(".heif")
  );
}

function isImage(file: File) {
  if (isHeicLike(file)) return true;
  const type = (file.type || "").toLowerCase();
  if (type.startsWith("image/")) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

function baseName(file: File) {
  return (
    file.name
      .replace(/\.[^.]+$/, "")
      .replace(/[\\/]/g, "_")
      .slice(0, 120) || "document"
  );
}

async function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Afbeelding kon niet worden geladen"));
      el.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function convertHeicToJpeg(file: File): Promise<Blob> {
  const heic2any = (await import("heic2any")).default;
  const result = await heic2any({
    blob: file,
    toType: "image/jpeg",
    quality: 0.92,
  });
  const blob = Array.isArray(result) ? result[0] : result;
  if (!(blob instanceof Blob)) {
    throw new Error("HEIC-conversie mislukt");
  }
  return blob;
}

function canvasBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function shrinkImage(source: Blob, original: File): Promise<File> {
  const img = await blobToImage(source);
  let edge = Math.min(START_EDGE, Math.max(img.width, img.height));
  const preferPng =
    (original.type === "image/png" || original.name.toLowerCase().endsWith(".png")) &&
    !isHeicLike(original);

  for (let step = 0; step < 8; step++) {
    const scale = Math.min(1, edge / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas niet beschikbaar");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    if (preferPng) {
      const png = await canvasBlob(canvas, "image/png");
      if (png && png.size > 0 && png.size <= VAULT_STORED_MAX_BYTES) {
        return new File([png], `${baseName(original)}.png`, { type: "image/png" });
      }
    }

    for (const quality of [0.92, 0.84, 0.76]) {
      const jpeg = await canvasBlob(canvas, "image/jpeg", quality);
      if (jpeg && jpeg.size > 0 && jpeg.size <= VAULT_STORED_MAX_BYTES) {
        return new File([jpeg], `${baseName(original)}.jpg`, {
          type: "image/jpeg",
        });
      }
    }

    if (edge <= MIN_EDGE) break;
    edge = Math.max(MIN_EDGE, Math.round(edge * 0.82));
  }

  throw new Error(
    "Foto blijft te groot na verkleinen. Kies een kleinere foto of een PDF tot 4 MB.",
  );
}

/**
 * Prepare a vault upload in the browser.
 * PDFs stay unchanged and must already be at most 4 MB.
 * Photos up to 25 MB are kept as-is when they already fit in 4 MB;
 * larger photos are shrunk at high quality until they fit.
 * HEIC is converted to JPEG so the file can be opened later.
 */
export async function prepareVaultFile(file: File): Promise<File> {
  if (isPdf(file)) {
    if (file.size > VAULT_STORED_MAX_BYTES) {
      throw new Error("Een PDF mag maximaal 4 MB zijn.");
    }
    return file;
  }

  if (!isImage(file)) {
    throw new Error("Alleen PDF of foto (JPG, PNG, WEBP, HEIC) is toegestaan.");
  }

  if (file.size > VAULT_PHOTO_MAX_BYTES) {
    throw new Error("Een foto mag maximaal 25 MB zijn vóór verkleinen.");
  }

  if (!isHeicLike(file) && file.size <= VAULT_STORED_MAX_BYTES) {
    return file;
  }

  let working: Blob = file;
  if (isHeicLike(file)) {
    try {
      working = await convertHeicToJpeg(file);
    } catch {
      working = file;
    }
    if (working !== file && working.size <= VAULT_STORED_MAX_BYTES) {
      return new File([working], `${baseName(file)}.jpg`, { type: "image/jpeg" });
    }
    if (working === file && file.size <= VAULT_STORED_MAX_BYTES) {
      return file;
    }
  }

  try {
    return await shrinkImage(working, file);
  } catch (error) {
    if (isHeicLike(file)) {
      throw new Error(
        "Apple-foto (HEIC) kon niet klein genoeg worden gemaakt. Exporteer als JPG of kies een kleinere foto.",
      );
    }
    throw error instanceof Error
      ? error
      : new Error("Foto verwerken mislukt.");
  }
}
