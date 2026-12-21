import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { contentTypes } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { getPublicBaseUrl } from "@/lib/site-url";
import { TypeForm } from "./type-form";

export const metadata = { title: "Jenis Konten" };

export default async function ContentTypeEditPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin("types.manage");
  const { id } = await params;
  let initial = null;
  if (id !== "new") {
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
    const [t] = await db.select().from(contentTypes).where(and(eq(contentTypes.id, id), eq(contentTypes.siteId, ctx.site.id)));
    if (!t) notFound();
    initial = { id: t.id, key: t.key, name: t.name, singular: t.singular, description: t.description ?? "", hasArchive: t.hasArchive, fields: t.fields.map((f) => ({ ...f, required: !!f.required, options: f.options ?? [], help: f.help ?? "" })) };
  }
  return <TypeForm initial={initial} siteUrl={(await getPublicBaseUrl(ctx.site.id)).replace(/\/$/, "")} />;
}
