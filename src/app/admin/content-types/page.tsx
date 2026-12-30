import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { Plus, Shapes } from "lucide-react";
import { db } from "@/db";
import { entries } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { adminUrl } from "@/lib/admin-path";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { listContentTypes } from "@/modules/entries/queries";

export const metadata = { title: "Jenis Konten" };

export default async function ContentTypesPage() {
  const ctx = await requireAdmin("types.manage");
  const [types, counts] = await Promise.all([
    listContentTypes(ctx.site.id),
    db.select({ typeId: entries.typeId, n: count() }).from(entries).where(eq(entries.siteId, ctx.site.id)).groupBy(entries.typeId),
  ]);
  const n = new Map(counts.map((c) => [c.typeId, c.n]));
  return (
    <>
      <PageHeader
        title="Jenis Konten"
        description="Buat jenis konten sendiri, misalnya Produk, Event, atau Portofolio, lengkap dengan field kustom."
        actions={<Button asChild><Link href={adminUrl("/admin/content-types/new")}><Plus /> Jenis baru</Link></Button>}
      />
      <Card>
        {types.length === 0 ? (
          <EmptyState icon={<Shapes className="size-6" />} title="Belum ada jenis konten" description="Contoh: jenis “Produk” dengan field Harga, Stok, dan Tautan beli. Entrinya tampil di /produk." />
        ) : (
          <ul className="divide-y">
            {types.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <Link href={adminUrl(`/admin/content-types/${t.id}`)} className="font-medium hover:underline">{t.name}</Link>
                  <p className="text-xs text-muted-foreground">
                    /{t.key} · {t.fields.length} field · {n.get(t.id) ?? 0} entri {!t.hasArchive && <Badge className="ml-1">tanpa halaman arsip</Badge>}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button asChild size="sm" variant="outline"><Link href={adminUrl(`/admin/entries/${t.key}`)}>Kelola entri</Link></Button>
                  <Button asChild size="sm" variant="ghost"><Link href={adminUrl(`/admin/content-types/${t.id}`)}>Ubah</Link></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
