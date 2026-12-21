import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { Layers } from "lucide-react";
import { db } from "@/db";
import { entries } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { adminUrl } from "@/lib/admin-path";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, EmptyState } from "@/components/ui/card";
import { listContentTypes } from "@/modules/entries/queries";

export const metadata = { title: "Konten Kustom" };

export default async function EntriesIndex() {
  const ctx = await requireAdmin("entries.manage");
  const [types, counts] = await Promise.all([
    listContentTypes(ctx.site.id),
    db.select({ typeId: entries.typeId, n: count() }).from(entries).where(eq(entries.siteId, ctx.site.id)).groupBy(entries.typeId),
  ]);
  const n = new Map(counts.map((c) => [c.typeId, c.n]));
  return (
    <>
      <PageHeader title="Konten Kustom" description="Konten selain artikel dan halaman, dikelompokkan per jenis." />
      {types.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Layers className="size-6" />}
            title="Belum ada jenis konten"
            description="Buat jenis konten dulu, misalnya Produk atau Event."
            action={ctx.can("types.manage") ? <Button asChild><Link href={adminUrl("/admin/content-types/new")}>Buat jenis konten</Link></Button> : undefined}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {types.map((t) => (
            <Card key={t.id}>
              <CardContent className="space-y-3">
                <div>
                  <Link href={adminUrl(`/admin/entries/${t.key}`)} className="text-lg font-semibold hover:underline">{t.name}</Link>
                  <p className="text-sm text-muted-foreground">{n.get(t.id) ?? 0} entri · /{t.key}</p>
                </div>
                {t.description && <p className="line-clamp-2 text-sm text-muted-foreground">{t.description}</p>}
                <div className="flex gap-2">
                  <Button asChild size="sm"><Link href={adminUrl(`/admin/entries/${t.key}/new`)}>Tambah {t.singular}</Link></Button>
                  <Button asChild size="sm" variant="outline"><Link href={adminUrl(`/admin/entries/${t.key}`)}>Lihat semua</Link></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
