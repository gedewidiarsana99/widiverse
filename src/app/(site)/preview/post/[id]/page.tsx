import type { Metadata } from "next";
import { notFound, forbidden } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { getAdminContext, sendToLogin } from "@/lib/rbac";
import { getPublishedPost } from "@/modules/public/queries";
import { renderPost } from "@/modules/public/render";

export const metadata: Metadata = { title: "Pratinjau", robots: { index: false, follow: false } };

export default async function PreviewPost({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminContext();
  if (!ctx) sendToLogin(`/preview/post/${id}`);
  const site = await getPublicSite();
  if (!site || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getPublishedPost(ctx.site.id, "", { id, includeDrafts: true });
  if (!data) notFound();
  if (data.post.authorId !== ctx.user.id && !ctx.can("posts.edit_any") && !data.coAuthors.some((a) => a.username === ctx.user.username)) forbidden();
  return renderPost({ ...site, id: ctx.site.id }, data, { preview: true });
}
