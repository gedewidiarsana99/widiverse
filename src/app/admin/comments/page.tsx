import Link from "next/link";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { comments, posts } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { Pagination } from "@/components/admin/pagination";
import { cn } from "@/lib/utils";
import { CommentsList } from "./comments-list";
import { adminUrl } from "@/lib/admin-path";

export const metadata = { title: "Komentar" };
const TABS = [["pending", "Menunggu"], ["approved", "Disetujui"], ["spam", "Spam"], ["trash", "Sampah"]] as const;

export default async function CommentsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const ctx = await requireAdmin("comments.moderate");
  const sp = await searchParams;
  const status = (TABS.find(([k]) => k === sp.status)?.[0] ?? "pending") as (typeof TABS)[number][0];
  const page = Math.max(1, Number(sp.page ?? 1));
  const per = 20;
  const where = and(eq(comments.siteId, ctx.site.id), eq(comments.status, status));
  const [rows, [{ total }], counts] = await Promise.all([
    db.select({ c: comments, postTitle: posts.title, postSlug: posts.slug }).from(comments).innerJoin(posts, eq(posts.id, comments.postId)).where(where).orderBy(desc(comments.createdAt)).limit(per).offset((page - 1) * per),
    db.select({ total: count() }).from(comments).where(where),
    db.select({ s: comments.status, n: count() }).from(comments).where(eq(comments.siteId, ctx.site.id)).groupBy(comments.status),
  ]);
  const cmap = Object.fromEntries(counts.map((c) => [c.s, c.n]));
  return (
    <>
      <PageHeader title="Komentar" description="Moderasi komentar pembaca." />
      <div className="mb-4 flex flex-wrap gap-1 text-sm">
        {TABS.map(([k, l]) => (
          <Link key={k} href={adminUrl(`/admin/comments?status=${k}`)} className={cn("rounded-lg px-3 py-1.5", status === k ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>{l} <span className="opacity-60">({cmap[k] ?? 0})</span></Link>
        ))}
      </div>
      <Card>
        <CommentsList status={status} rows={rows.map((r) => ({ ...r.c, postTitle: r.postTitle, postSlug: r.postSlug }))} />
        <Pagination page={page} pages={Math.max(1, Math.ceil(total / per))} basePath={adminUrl("/admin/comments")} params={{ status }} />
      </Card>
    </>
  );
}
