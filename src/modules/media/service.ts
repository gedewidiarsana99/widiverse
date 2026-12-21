/**
 * Media processing: file validation (size + magic-byte sniffing), image
 * optimisation to WebP, responsive variants, metadata extraction.
 */
import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { db } from "@/db";
import { media, type MediaVariant } from "@/db/schema";
import { storage } from "@/lib/storage";
import { slugify } from "@/lib/utils";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const VARIANT_WIDTHS = [320, 640, 1024, 1600];

const DOC_TYPES: Record<string, { ext: string; kind: string }> = {
  "application/pdf": { ext: "pdf", kind: "document" },
  "application/msword": { ext: "doc", kind: "document" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { ext: "docx", kind: "document" },
  "application/vnd.ms-excel": { ext: "xls", kind: "document" },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { ext: "xlsx", kind: "document" },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": { ext: "pptx", kind: "document" },
  "text/plain": { ext: "txt", kind: "document" },
  "text/csv": { ext: "csv", kind: "document" },
  "application/zip": { ext: "zip", kind: "document" },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/webm": { ext: "webm", kind: "video" },
  "audio/mpeg": { ext: "mp3", kind: "audio" },
};
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

/** Minimal magic-byte check so a renamed script can't pose as a PDF/image. */
function sniff(buf: Buffer): string | null {
  const hex = buf.subarray(0, 12).toString("hex");
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (hex.startsWith("89504e47")) return "image/png";
  if (hex.startsWith("47494638")) return "image/gif";
  if (hex.startsWith("52494646") && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.subarray(4, 12).toString().startsWith("ftypavif")) return "image/avif";
  if (hex.startsWith("25504446")) return "application/pdf";
  if (hex.startsWith("504b0304")) return "zip"; // docx/xlsx/pptx/zip
  if (hex.startsWith("d0cf11e0")) return "ole"; // doc/xls
  if (buf.subarray(4, 8).toString() === "ftyp") return "video/mp4";
  if (hex.startsWith("1a45dfa3")) return "video/webm";
  if (hex.startsWith("494433") || hex.startsWith("fffb")) return "audio/mpeg";
  return null;
}

export class UploadError extends Error {}

export async function processUpload(opts: { siteId: string; uploaderId: string; file: File; folderId?: string | null }) {
  const { file, siteId, uploaderId } = opts;
  const folderId = opts.folderId ?? null;
  const buf = Buffer.from(await file.arrayBuffer());
  const declared = file.type || "application/octet-stream";
  const sniffed = sniff(buf);
  const now = new Date();
  const dir = `${siteId}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const base = (slugify(file.name.replace(/\.[^.]+$/, "")) || "file").slice(0, 60);
  const rand = randomBytes(4).toString("hex");

  if (IMAGE_TYPES.has(declared) || (sniffed && IMAGE_TYPES.has(sniffed))) {
    if (!sniffed || !IMAGE_TYPES.has(sniffed)) throw new UploadError("File gambar tidak valid.");
    if (buf.length > MAX_IMAGE_BYTES) throw new UploadError("Ukuran gambar maksimal 10 MB.");
    const img = sharp(buf, { animated: sniffed === "image/gif" }).rotate();
    const meta = await img.metadata();
    if (!meta.width || !meta.height) throw new UploadError("Tidak dapat membaca dimensi gambar.");

    let body: Buffer;
    let mimeType: string;
    let ext: string;
    if (sniffed === "image/gif") {
      body = buf; // keep animation
      mimeType = "image/gif";
      ext = "gif";
    } else {
      body = await img.clone().resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      mimeType = "image/webp";
      ext = "webp";
    }
    const key = `${dir}/${base}-${rand}.${ext}`;
    const url = await storage().put(key, body, mimeType);

    const variants: MediaVariant[] = [];
    if (sniffed !== "image/gif") {
      for (const w of VARIANT_WIDTHS) {
        if (w >= meta.width) continue;
        const vb = await sharp(buf).rotate().resize({ width: w }).webp({ quality: 78 }).toBuffer();
        variants.push({ width: w, url: await storage().put(`${dir}/${base}-${rand}-${w}w.webp`, vb, "image/webp") });
      }
    }
    const width = Math.min(meta.width, sniffed === "image/gif" ? meta.width : 2400);
    const height = Math.round((meta.height / meta.width) * width);
    const [row] = await db
      .insert(media)
      .values({ siteId, uploaderId, folderId, filename: `${base}.${ext}`, originalName: file.name.slice(0, 200), storageKey: key, url, mimeType, kind: "image", size: body.length, width, height, variants, title: file.name.replace(/\.[^.]+$/, "").slice(0, 200) })
      .returning();
    return row;
  }

  const doc = DOC_TYPES[declared];
  if (!doc) throw new UploadError("Tipe file tidak diizinkan.");
  if (buf.length > MAX_FILE_BYTES) throw new UploadError("Ukuran file maksimal 25 MB.");
  const textual = declared.startsWith("text/");
  const okSniff =
    textual ? !buf.subarray(0, 2048).includes(0) :
    declared === "application/pdf" ? sniffed === "application/pdf" :
    ["docx", "xlsx", "pptx", "zip"].includes(doc.ext) ? sniffed === "zip" :
    ["doc", "xls"].includes(doc.ext) ? sniffed === "ole" :
    sniffed === declared || (declared === "video/mp4" && sniffed === "video/mp4");
  if (!okSniff) throw new UploadError("Isi file tidak sesuai dengan tipenya.");

  const key = `${dir}/${base}-${rand}.${doc.ext}`;
  const url = await storage().put(key, buf, declared);
  const [row] = await db
    .insert(media)
    .values({ siteId, uploaderId, folderId, filename: `${base}.${doc.ext}`, originalName: file.name.slice(0, 200), storageKey: key, url, mimeType: declared, kind: doc.kind, size: buf.length, title: file.name.replace(/\.[^.]+$/, "").slice(0, 200) })
    .returning();
  return row;
}

export async function deleteMediaFiles(row: { storageKey: string; variants: MediaVariant[] }) {
  await storage().delete(row.storageKey);
  for (const v of row.variants) {
    const key = row.storageKey.replace(/\.[^.]+$/, `-${v.width}w.webp`);
    await storage().delete(key);
  }
}

/** Builds a srcset string from stored variants. */
export function srcSet(m: { url: string; width: number | null; variants: MediaVariant[] }) {
  const parts = m.variants.map((v) => `${v.url} ${v.width}w`);
  if (m.width) parts.push(`${m.url} ${m.width}w`);
  return parts.join(", ");
}
