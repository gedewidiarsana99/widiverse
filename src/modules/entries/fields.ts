/**
 * Custom content types: field definitions and value validation. Shared by the
 * admin forms (client) and the server actions, so it must stay free of server imports.
 */
import { z } from "zod";
import type { ContentFieldDef } from "@/db/schema";

export const FIELD_TYPES: { value: ContentFieldDef["type"]; label: string }[] = [
  { value: "text", label: "Teks singkat" },
  { value: "textarea", label: "Teks panjang" },
  { value: "number", label: "Angka" },
  { value: "date", label: "Tanggal" },
  { value: "url", label: "Tautan (URL)" },
  { value: "email", label: "Email" },
  { value: "image", label: "Gambar" },
  { value: "select", label: "Pilihan" },
  { value: "boolean", label: "Ya / Tidak" },
];

/** First URL segments the CMS already uses; a type key may not take them. */
export const RESERVED_KEYS = new Set([
  "blog", "category", "tag", "author", "archive", "search", "preview", "login", "admin", "api", "uploads", "feed", "feed.xml", "sitemap.xml", "robots.txt",
  "ads.txt", "_next", "static", "public", "page", "wp-admin", "wp-login.php", "newsletter",
]);

const key = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9-]{0,39}$/, "Gunakan huruf kecil, angka, dan tanda hubung; diawali huruf");

export const fieldDefSchema = z.object({
  key: z.string().trim().regex(/^[a-z][a-z0-9_]{0,39}$/, "Kunci field: huruf kecil, angka, garis bawah; diawali huruf"),
  label: z.string().trim().min(1, "Label field wajib diisi").max(80),
  type: z.enum(["text", "textarea", "number", "date", "url", "email", "image", "select", "boolean"]),
  required: z.boolean().optional().default(false),
  options: z.array(z.string().trim().min(1).max(80)).max(50).optional().default([]),
  help: z.string().trim().max(200).optional().default(""),
});

export const contentTypeSchema = z
  .object({
    id: z.uuid().optional(),
    key: key.refine((k) => !RESERVED_KEYS.has(k), "Alamat ini sudah dipakai sistem, pilih yang lain"),
    name: z.string().trim().min(1, "Nama wajib diisi").max(60),
    singular: z.string().trim().min(1, "Nama tunggal wajib diisi").max(60),
    description: z.string().trim().max(500).optional().default(""),
    hasArchive: z.boolean().default(true),
    fields: z.array(fieldDefSchema).max(40).default([]),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.fields.forEach((f, i) => {
      if (seen.has(f.key)) ctx.addIssue({ code: "custom", path: ["fields", i, "key"], message: `Kunci "${f.key}" dipakai dua kali` });
      seen.add(f.key);
      if (f.type === "select" && !f.options.length) ctx.addIssue({ code: "custom", path: ["fields", i, "options"], message: `Field "${f.label}" butuh minimal satu pilihan` });
    });
  });
export type ContentTypeInput = z.input<typeof contentTypeSchema>;

/** Validates and normalises entry field values against the type's definitions. Unknown keys are dropped. */
export function cleanFieldValues(defs: ContentFieldDef[], raw: Record<string, unknown>): { values: Record<string, unknown>; errors: Record<string, string> } {
  const values: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const f of defs) {
    const v = raw[f.key];
    const empty = v === undefined || v === null || v === "";
    if (f.type === "boolean") { values[f.key] = v === true || v === "true"; continue; }
    if (empty) {
      if (f.required) errors[f.key] = `${f.label} wajib diisi`;
      continue;
    }
    const str = String(v).trim();
    switch (f.type) {
      case "number": {
        const n = Number(str);
        if (!Number.isFinite(n)) errors[f.key] = `${f.label} harus angka`; else values[f.key] = n;
        break;
      }
      case "date":
        if (!/^\d{4}-\d{2}-\d{2}$/.test(str) || Number.isNaN(Date.parse(str))) errors[f.key] = `${f.label} bukan tanggal yang valid`; else values[f.key] = str;
        break;
      case "url":
        if (!/^(https?:\/\/|\/)/i.test(str) || !z.url().safeParse(str.startsWith("/") ? `https://x${str}` : str).success) errors[f.key] = `${f.label} harus URL (https://…)`; else values[f.key] = str.slice(0, 1000);
        break;
      case "image":
        if (!/^(https?:\/\/|\/)/i.test(str)) errors[f.key] = `${f.label} tidak valid`; else values[f.key] = str.slice(0, 1000);
        break;
      case "email":
        if (!z.email().safeParse(str).success) errors[f.key] = `${f.label} bukan email yang valid`; else values[f.key] = str.slice(0, 200);
        break;
      case "select":
        if (!(f.options ?? []).includes(str)) errors[f.key] = `${f.label}: pilihan tidak dikenal`; else values[f.key] = str;
        break;
      case "textarea":
        values[f.key] = str.slice(0, 10000);
        break;
      default:
        values[f.key] = str.slice(0, 500);
    }
  }
  return { values, errors };
}
