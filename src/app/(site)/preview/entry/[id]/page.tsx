import type { Metadata } from "next";
import { notFound, forbidden } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { getAdminContext, sendToLogin } from "@/lib/rbac";
import { getPublishedEntry } from "@/modules/entries/queries";
import { renderEntry } from "@/modules/public/render";

export const metadata: Metadata = { title: "Pratinjau", robots: { index: false, follow: false } };

export default async function PreviewEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminContext();
  if (!ctx) sendToLogin(`/preview/entry/${id}`);
  const site = await getPublicSite();
  if (!site || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  if (!ctx.can("entries.manage")) forbidden();
  const data = await getPublishedEntry(ctx.site.id, "", "", { id, includeDrafts: true });
  if (!data) notFound();
  return renderEntry({ ...site, id: ctx.site.id }, data, { preview: true });
}
