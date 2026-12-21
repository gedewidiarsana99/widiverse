import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Blocks, Plus } from "lucide-react";
import { db } from "@/db";
import { reusableBlocks } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { adminUrl } from "@/lib/admin-path";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { stripHtml, truncate } from "@/lib/utils";

export const metadata = { title: "Blok" };

export default async function BlocksPage() {
  const ctx = await requireAdmin("blocks.manage");
  const rows = await db.select().from(reusableBlocks).where(eq(reusableBlocks.siteId, ctx.site.id)).orderBy(asc(reusableBlocks.name));
  return (
    <>
      <PageHeader
        title="Blok"
        description="Potongan konten yang ditulis sekali lalu dipakai di banyak tempat. Mengubah blok langsung mengubah semua tempat yang memakainya."
        actions={<Button asChild><Link href={adminUrl("/admin/blocks/new")}><Plus /> Blok baru</Link></Button>}
      />
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<Blocks className="size-6" />} title="Belum ada blok" description="Contoh: kotak promo, ajakan berlangganan, info kontak, atau catatan penulis di akhir artikel." />
        ) : (
          <ul className="divide-y">
            {rows.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <Link href={adminUrl(`/admin/blocks/${b.id}`)} className="font-medium hover:underline">{b.name}</Link>
                  <p className="truncate text-xs text-muted-foreground">{truncate(stripHtml(b.content), 120) || "(kosong)"}</p>
                </div>
                <code className="rounded bg-muted px-2 py-1 text-xs">[blok:{b.key}]</code>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-4 text-sm text-muted-foreground">
        Cara memakai: di editor artikel atau halaman, klik tombol <b>Sisipkan blok</b>, atau ketik kodenya (misalnya <code>[blok:promo]</code>) di paragraf tersendiri. Blok juga bisa dipasang di sidebar dan footer lewat Tampilan → Widget.
      </p>
    </>
  );
}
