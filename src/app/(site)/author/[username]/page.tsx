import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { siteMembers, users } from "@/db/schema";
import { getPublicSite } from "@/lib/tenant";
import { getSiteContext, listPublishedPosts } from "@/modules/public/queries";
import { buildMetadata, redirectOrNotFound } from "@/modules/seo/metadata";
import { getThemeModule } from "@/themes/registry";

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ page?: string }> };

async function load(username: string) {
  const site = await getPublicSite();
  if (!site) return null;
  const [author] = await db
    .select({ id: users.id, name: users.name, username: users.username, bio: users.bio, avatarUrl: users.avatarUrl })
    .from(users)
    .innerJoin(siteMembers, and(eq(siteMembers.userId, users.id), eq(siteMembers.siteId, site.id)))
    .where(and(eq(users.username, username), isNull(users.deletedAt)));
  return { site, author };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load(decodeURIComponent((await params).username));
  if (!r?.author) return {};
  return buildMetadata({ site: r.site, title: r.author.name, description: r.author.bio, path: `/author/${r.author.username}` });
}

export default async function AuthorRoute({ params, searchParams }: Props) {
  const { username } = await params;
  const r = await load(decodeURIComponent(username));
  if (!r) notFound();
  if (!r.author) return redirectOrNotFound(r.site.id, `/author/${username}`);
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const [ctx, list] = await Promise.all([getSiteContext(r.site), listPublishedPosts({ siteId: r.site.id, authorId: r.author.id, page })]);
  return getThemeModule(ctx.codeTheme).Author({
    site: ctx, total: list.total, kind: "author", author: r.author, posts: list.posts, page, totalPages: list.totalPages, basePath: `/author/${r.author.username}`,
    breadcrumbs: [{ label: "Beranda", href: "/" }, { label: `Penulis: ${r.author.name}` }],
  });
}
