/**
 * Photo attachment rules, shared by the upload form (browser) and the upload
 * Server Function. The database and storage bucket enforce the same types
 * and a 5 MB ceiling as a final backstop.
 */

export const REPAIR_ATTACHMENTS_BUCKET = "repair-attachments";

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const IMAGE_EXTENSIONS: Record<AllowedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Upload limit after the browser has resized the photo. Kept below the
 * ~4.5 MB request limit of serverless hosting (Vercel) so uploads work the
 * same locally and in production.
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Photos larger than this are resized in the browser before upload. */
export const RESIZE_MAX_DIMENSION = 2048;

export const MAX_ATTACHMENTS_PER_REPAIR = 20;

/**
 * Identifies the image type from the file's first bytes. The browser-sent
 * MIME type and file name are not trusted.
 */
export function detectImageType(bytes: Uint8Array): AllowedImageType | null {
  const startsWith = (signature: number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte);

  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  // "RIFF" .... "WEBP"
  if (
    startsWith([0x52, 0x49, 0x46, 0x46]) &&
    startsWith([0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return "image/webp";
  }
  return null;
}

/** File name safe for display and the database (no paths, capped length). */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[^\p{L}\p{N}\s._-]/gu, "").trim();
  return (cleaned || "photo").slice(0, 200);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
