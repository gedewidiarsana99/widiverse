import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { getAdminContext, sendToLogin } from "@/lib/rbac";
import { getPublishedPage } from "@/modules/public/queries";
import { renderPage } from "@/modules/public/render";

export const metadata: Metadata = { title: "Pratinjau", robots: { index: false, follow: false } };

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminContext();
  if (!ctx) sendToLogin(`/preview/page/${id}`);
  if (!ctx.can("pages.manage")) notFound();
  const site = await getPublicSite();
  if (!site || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getPublishedPage(ctx.site.id, "", { id, includeDrafts: true });
  if (!data) notFound();
  return renderPage({ ...site, id: ctx.site.id }, data, { preview: true });
}
