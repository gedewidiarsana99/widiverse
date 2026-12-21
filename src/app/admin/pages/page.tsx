import Link from "next/link";
import { Plus, StickyNote } from "lucide-react";
import { format } from "date-fns";
import { requireAdmin } from "@/lib/rbac";
import { listPagesAdmin } from "@/modules/content/queries";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { StatusBadge } from "@/components/admin/status-badge";
import { cn } from "@/lib/utils";
import { PageRowActions } from "./row-actions";
import { adminUrl } from "@/lib/admin-path";

export const metadata = { title: "Halaman" };

export default async function PagesList({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const ctx = await requireAdmin("pages.manage");
  const { status = "all", q } = await searchParams;
  const rows = await listPagesAdmin(ctx.site.id, status, q);
  const templates: Record<string, string> = { default: "Default", "full-width": "Lebar penuh", landing: "Landing", contact: "Kontak", sitemap: "Peta situs" };
  return (
    <>
      <PageHeader title="Halaman" description="Halaman statis seperti Tentang, Kontak, dan Kebijakan Privasi." actions={<Button asChild><Link href={adminUrl("/admin/pages/new")}><Plus /> Tambah Halaman</Link></Button>} />
      <div className="mb-4 flex gap-1 text-sm">
        {[["all", "Semua"], ["published", "Terbit"], ["draft", "Draf"], ["trash", "Sampah"]].map(([k, l]) => (
          <Link key={k} href={adminUrl(`/admin/pages?status=${k}`)} className={cn("rounded-lg px-3 py-1.5", status === k ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>{l}</Link>
        ))}
      </div>
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<StickyNote />} title="Belum ada halaman" action={<Button asChild><Link href={adminUrl("/admin/pages/new")}>Buat halaman</Link></Button>} />
        ) : (
          <Table>
            <THead><tr><TH>Judul</TH><TH className="hidden md:table-cell">Permalink</TH><TH className="hidden md:table-cell">Template</TH><TH>Status</TH><TH className="hidden sm:table-cell">Diubah</TH><TH /></tr></THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD><Link href={adminUrl(`/admin/pages/${r.id}`)} className="font-medium hover:text-primary">{r.parentId ? "— " : ""}{r.title}</Link></TD>
                  <TD className="hidden font-mono text-xs text-muted-foreground md:table-cell">/{r.slug}</TD>
                  <TD className="hidden text-muted-foreground md:table-cell">{templates[r.template] ?? r.template}</TD>
                  <TD><StatusBadge status={r.status} /></TD>
                  <TD className="hidden text-xs text-muted-foreground sm:table-cell">{format(r.updatedAt, "d MMM yyyy")}</TD>
                  <TD className="text-right"><PageRowActions id={r.id} slug={r.slug} trash={r.status === "trash"} /></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
