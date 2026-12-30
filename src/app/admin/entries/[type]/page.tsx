import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { requireAdmin } from "@/lib/rbac";
import { adminUrl } from "@/lib/admin-path";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { getContentTypeByKey, listEntriesAdmin } from "@/modules/entries/queries";
import { EntriesTable } from "./entries-table";

export const metadata = { title: "Konten Kustom" };

const TABS = [["all", "Semua"], ["published", "Terbit"], ["scheduled", "Terjadwal"], ["draft", "Draf"], ["private", "Privat"]] as const;

export default async function EntriesList({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireAdmin("entries.manage");
  const type = await getContentTypeByKey(ctx.site.id, (await params).type);
  if (!type) notFound();
  const sp = await searchParams;
  const status = sp.status ?? "all";
  const [data, settings] = await Promise.all([listEntriesAdmin(ctx.site.id, type.id, { status, q: sp.q, page: Number(sp.page ?? 1) }), getSettings(ctx.site.id)]);
  const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: settings.general.timezone });
  return (
    <>
      <PageHeader
        title={type.name}
        description={type.description ?? `${data.total} entri`}
        actions={<>
          {ctx.can("types.manage") && <Button asChild variant="outline"><Link href={adminUrl(`/admin/content-types/${type.id}`)}>Atur field</Link></Button>}
          <Button asChild><Link href={adminUrl(`/admin/entries/${type.key}/new`)}><Plus /> Tambah {type.singular}</Link></Button>
        </>}
      />
      <div className="mb-4 flex flex-wrap gap-1 text-sm">
        {TABS.map(([k, l]) => (
          <Link key={k} href={adminUrl(`/admin/entries/${type.key}?status=${k}`)} className={cn("rounded-lg px-3 py-1.5", status === k ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>{l}</Link>
        ))}
      </div>
      <Card>
        <form className="flex gap-2 border-b p-3" action={adminUrl(`/admin/entries/${type.key}`)}>
          <input type="hidden" name="status" value={status} />
          <input name="q" defaultValue={sp.q} placeholder="Cari judul…" className="h-9 min-w-48 flex-1 rounded-lg border bg-background px-3 text-sm" />
          <Button variant="outline">Cari</Button>
        </form>
        <EntriesTable typeKey={type.key} singular={type.singular} rows={data.rows.map((r) => ({ ...r, date: fmt.format(r.publishedAt ?? r.updatedAt) }))} />
        <Pagination page={data.page} pages={data.pages} basePath={adminUrl(`/admin/entries/${type.key}`)} params={{ status, q: sp.q }} />
      </Card>
    </>
  );
}
