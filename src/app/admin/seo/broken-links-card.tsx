"use client";
import { useEffect, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { adminUrl } from "@/lib/admin-path";
import { scanLinksAction } from "@/modules/links/actions";

type Item = { id: string; url: string; reason: string; title: string; type: "posts" | "pages"; entityId: string };

export function BrokenLinksCard({ links, scan }: { links: Item[]; scan: { running: boolean; finishedLabel: string | null; checked: number } | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const running = !!scan?.running;

  // Show the result as soon as the background scan is done.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [running, router]);

  const scanNow = () => start(async () => {
    const r = await scanLinksAction();
    if (r.ok) toast.success(r.message); else toast.error(r.error);
    router.refresh();
  });

  return (
    <Card className="mb-6">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>Tautan rusak{links.length > 0 && ` (${links.length})`}</CardTitle>
        <Button size="sm" variant="outline" onClick={scanNow} disabled={pending || running}>{pending || running ? <Loader2 className="animate-spin" /> : <RefreshCw />} {running ? "Memeriksa…" : "Periksa sekarang"}</Button>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {links.length > 0 ? (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {links.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <div className="min-w-0 flex-1">
                  <Link href={adminUrl(`/admin/${l.type}/${l.entityId}`)} className="font-medium hover:underline">{l.title}</Link>
                  <p className="truncate font-mono text-xs text-muted-foreground" title={l.url}>{l.url}</p>
                </div>
                <Badge tone="amber">{l.reason}</Badge>
              </li>
            ))}
          </ul>
        ) : scan?.finishedLabel ? (
          <p className="flex items-center gap-2 text-emerald-600"><CheckCircle2 className="size-4" /> Tidak ada tautan rusak</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {scan?.finishedLabel ? `Terakhir diperiksa ${scan.finishedLabel}, ${scan.checked} tautan. ` : "Belum pernah diperiksa. "}
          Artikel dan halaman yang terbit diperiksa otomatis seminggu sekali lewat cron.
        </p>
      </CardContent>
    </Card>
  );
}
