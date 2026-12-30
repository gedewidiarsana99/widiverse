import { z } from "zod";

export const seoSchema = z.object({
  title: z.string().max(200).optional().default(""),
  description: z.string().max(320).optional().default(""),
  canonical: z.union([z.literal(""), z.url()]).optional().default(""),
  ogImage: z.string().max(500).optional().default(""),
  noindex: z.boolean().optional().default(false),
  nofollow: z.boolean().optional().default(false),
  noAds: z.boolean().optional().default(false),
  importSource: z.string().max(100).optional(),
});

export const postStatusSchema = z.enum(["draft", "pending", "scheduled", "published", "private"]);

export const postInputSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Judul wajib diisi").max(250),
  slug: z.string().trim().max(120).optional().default(""),
  content: z.string().max(2_000_000).default(""),
  excerpt: z.string().max(1000).optional().default(""),
  status: postStatusSchema.default("draft"),
  publishedAt: z.string().optional().nullable(), // ISO string from datetime-local
  featuredImageId: z.uuid().nullable().optional(),
  categoryIds: z.array(z.uuid()).max(50).default([]),
  tags: z.array(z.string().trim().min(1).max(60)).max(50).default([]),
  allowComments: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  authorId: z.uuid().optional(),
  assigneeId: z.uuid().nullable().optional(),
  coAuthorIds: z.array(z.uuid()).max(10).optional(),
  /** Series name, created when new; "" = not in a series; undefined = unchanged. */
  seriesName: z.string().trim().max(120).optional(),
  seriesPart: z.coerce.number().int().min(1, "Minimal 1").max(999).optional(),
  language: z.string().max(10).nullable().optional(),
  /** Id of a post this one translates; null = unlink; undefined = unchanged. */
  translationOf: z.uuid().nullable().optional(),
  seo: seoSchema.default({ title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, noAds: false }),
});
export type PostInput = z.input<typeof postInputSchema>;

export const pageInputSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Judul wajib diisi").max(250),
  slug: z.string().trim().max(120).optional().default(""),
  content: z.string().max(2_000_000).default(""),
  status: postStatusSchema.default("draft"),
  publishedAt: z.string().optional().nullable(),
  template: z.enum(["default", "full-width", "landing", "contact", "sitemap"]).default("default"),
  parentId: z.uuid().nullable().optional(),
  menuOrder: z.coerce.number().int().default(0),
  language: z.string().max(10).nullable().optional(),
  translationOf: z.uuid().nullable().optional(),
  featuredImageId: z.uuid().nullable().optional(),
  seo: seoSchema.default({ title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, noAds: false }),
});
export type PageInput = z.input<typeof pageInputSchema>;

export function zodFieldErrors(err: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const k = issue.path.join(".") || "_";
    (out[k] ??= []).push(issue.message);
  }
  return out;
}
