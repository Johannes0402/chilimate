"use client";

import { RECEIPT_MAX_BYTES } from "@/lib/receipts";

/** Phone cameras often exceed the upload limit before compression. */
export const ORIGINAL_IMAGE_MAX_BYTES = 25 * 1024 * 1024;
const MAX_EDGE = 1600;
const TARGET_BYTES = 1_200_000;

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
  return type.startsWith("image/");
}

async function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Afbeelding kon niet worden geladen"));
      el.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function convertHeicToJpeg(file: File): Promise<Blob> {
  const heic2any = (await import("heic2any")).default;
  const result = await heic2any({
    blob: file,
    toType: "image/jpeg",
    quality: 0.85,
  });
  const blob = Array.isArray(result) ? result[0] : result;
  if (!(blob instanceof Blob)) {
    throw new Error("HEIC-conversie mislukt");
  }
  return blob;
}

async function resizeToJpeg(source: Blob): Promise<File> {
  const img = await blobToImage(source);
  const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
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

  let quality = 0.82;
  let blob: Blob | null = null;
  for (let i = 0; i < 8; i++) {
    blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality);
    });
    if (!blob) break;
    if (blob.size <= TARGET_BYTES || quality <= 0.45) break;
    quality -= 0.08;
  }

  if (!blob || blob.size === 0) {
    throw new Error("Verkleinen van de foto mislukt");
  }
  if (blob.size > RECEIPT_MAX_BYTES) {
    throw new Error(
      "Foto blijft te groot na verkleinen. Probeer dichterbij/scherper of een PDF.",
    );
  }

  const base =
    (source instanceof File ? source.name : "bon")
      .replace(/\.[^.]+$/, "")
      .replace(/[\\/]/g, "_")
      .slice(0, 120) || "bon";
  return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
}

/**
 * Normalize receipt uploads: convert Apple HEIC → JPEG, resize/compress photos.
 * PDFs are left unchanged (still size-checked).
 */
export async function prepareReceiptFile(file: File): Promise<File> {
  if (isPdf(file)) {
    if (file.size > RECEIPT_MAX_BYTES) {
      throw new Error("PDF mag maximaal 4 MB zijn.");
    }
    return file;
  }

  if (!isImage(file)) {
    throw new Error("Alleen PDF of foto (JPG, PNG, WEBP, HEIC) is toegestaan.");
  }

  if (file.size > ORIGINAL_IMAGE_MAX_BYTES) {
    throw new Error("Foto mag maximaal 25 MB zijn vóór verkleinen.");
  }

  let working: Blob = file;
  if (isHeicLike(file)) {
    try {
      working = await convertHeicToJpeg(file);
    } catch {
      // Safari can often decode HEIC natively into an <img>; fall through.
      working = file;
    }
  }

  try {
    return await resizeToJpeg(working);
  } catch (error) {
    if (isHeicLike(file)) {
      throw new Error(
        "Apple-foto (HEIC) kon niet worden omgezet. Zet in iPhone Camera ‘Meest compatibel’ of exporteer als JPG.",
      );
    }
    throw error instanceof Error
      ? error
      : new Error("Foto verwerken mislukt.");
  }
}
