import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { entries, media } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { getPublicBaseUrl } from "@/lib/site-url";
import { getContentTypeByKey } from "@/modules/entries/queries";
import { EntryEditor } from "./entry-editor";

export const metadata = { title: "Konten Kustom" };

export default async function EntryEditPage({ params }: { params: Promise<{ type: string; id: string }> }) {
  const ctx = await requireAdmin("entries.manage");
  const { type: key, id } = await params;
  const type = await getContentTypeByKey(ctx.site.id, key);
  if (!type) notFound();
  let entry = null;
  let image = null;
  if (id !== "new") {
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
    [entry] = await db.select().from(entries).where(and(eq(entries.id, id), eq(entries.typeId, type.id)));
    if (!entry) notFound();
    if (entry.featuredImageId) [image] = await db.select({ id: media.id, url: media.url, alt: media.alt }).from(media).where(eq(media.id, entry.featuredImageId));
  }
  return (
    <EntryEditor
      key={entry?.id ?? "new"}
      type={{ id: type.id, key: type.key, name: type.name, singular: type.singular, fields: type.fields }}
      siteUrl={(await getPublicBaseUrl(ctx.site.id)).replace(/\/$/, "")}
      initial={entry ? {
        id: entry.id, title: entry.title, slug: entry.slug, content: entry.content, excerpt: entry.excerpt ?? "",
        status: entry.status === "scheduled" ? "published" : entry.status === "trash" || entry.status === "pending" ? "draft" : entry.status,
        publishedAt: entry.publishedAt?.toISOString() ?? null, fields: entry.fields,
        seo: { title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, ...entry.seo },
      } : null}
      image={image ?? null}
    />
  );
}
