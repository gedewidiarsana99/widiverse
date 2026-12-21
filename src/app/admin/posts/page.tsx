import Link from "next/link";
import { Plus } from "lucide-react";
import { requireAdmin } from "@/lib/rbac";
import { listCategoriesTree, listPostsAdmin, postStatusCounts } from "@/modules/content/queries";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Pagination } from "@/components/admin/pagination";
import { cn } from "@/lib/utils";
import { PostsTable } from "./posts-table";
import { adminUrl } from "@/lib/admin-path";

export const metadata = { title: "Artikel" };

const TABS = [
  ["all", "Semua"], ["published", "Terbit"], ["scheduled", "Terjadwal"], ["draft", "Draf"], ["pending", "Menunggu"], ["private", "Privat"], ["trash", "Sampah"],
] as const;

export default async function PostsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireAdmin("posts.create");
  const sp = await searchParams;
  const status = sp.status ?? "all";
  // Users without edit_any only see posts they write, co-write or review.
  const authorId = ctx.can("posts.edit_any") ? sp.author : undefined;
  const involving = ctx.can("posts.edit_any") ? undefined : ctx.user.id;
  const assignedTo = sp.assigned === "me" ? ctx.user.id : undefined;
  const [data, counts, cats, settings] = await Promise.all([
    listPostsAdmin({ siteId: ctx.site.id, status, q: sp.q, categoryId: sp.category, authorId, involving, assignedTo, page: Number(sp.page ?? 1) }),
    postStatusCounts(ctx.site.id),
    listCategoriesTree(ctx.site.id),
    getSettings(ctx.site.id),
  ]);

  return (
    <>
      <PageHeader title="Artikel" description={`${counts.all ?? 0} artikel di website ini`} actions={<Button asChild><Link href={adminUrl("/admin/posts/new")}><Plus /> Tambah Artikel</Link></Button>} />
      <div className="mb-4 flex flex-wrap gap-1 text-sm">
        {TABS.map(([key, label]) => (
          <Link key={key} href={adminUrl(`/admin/posts?status=${key}`)} className={cn("rounded-lg px-3 py-1.5", status === key && !assignedTo ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>
            {label} <span className="opacity-60">({counts[key] ?? 0})</span>
          </Link>
        ))}
        <Link href={adminUrl("/admin/posts?assigned=me")} className={cn("ml-auto rounded-lg px-3 py-1.5", assignedTo ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>
          Ditugaskan ke saya
        </Link>
      </div>
      <Card>
        <form className="flex flex-wrap gap-2 border-b p-3" action={adminUrl("/admin/posts")}>
          <input type="hidden" name="status" value={status} />
          {assignedTo && <input type="hidden" name="assigned" value="me" />}
          <input name="q" defaultValue={sp.q} placeholder="Cari judul…" className="h-9 min-w-48 flex-1 rounded-lg border bg-background px-3 text-sm" />
          <select name="category" defaultValue={sp.category ?? ""} className="h-9 rounded-lg border bg-background px-2 text-sm">
            <option value="">Semua kategori</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{"— ".repeat(c.depth)}{c.name}</option>)}
          </select>
          <Button variant="outline">Filter</Button>
        </form>
        <PostsTable rows={data.rows} trash={status === "trash"} canPublish={ctx.can("posts.publish")} permalink={settings.writing.permalinkStructure} />
        <Pagination page={data.page} pages={data.pages} basePath={adminUrl("/admin/posts")} params={{ status, q: sp.q, category: sp.category, assigned: sp.assigned }} />
      </Card>
    </>
  );
}
