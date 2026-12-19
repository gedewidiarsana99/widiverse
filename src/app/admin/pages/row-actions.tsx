"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MoreHorizontal } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { deletePagesAction, restorePagesAction } from "@/modules/content/page-actions";
import { adminUrl } from "@/lib/admin-path";

export function PageRowActions({ id, slug, trash }: { id: string; slug: string; trash: boolean }) {
  const router = useRouter();
  const act = async (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => {
    const r = await fn();
    if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Aksi"><MoreHorizontal /></Button></DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem asChild><Link href={adminUrl(`/admin/pages/${id}`)}>Edit</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href={`/${slug}`} target="_blank">Lihat</Link></DropdownMenuItem>
        {trash ? (
          <>
            <DropdownMenuItem onSelect={() => act(() => restorePagesAction([id]))}>Pulihkan</DropdownMenuItem>
            <DropdownMenuItem className="text-destructive" onSelect={() => confirm("Hapus permanen? Tidak dapat dibatalkan.") && act(() => deletePagesAction([id], true))}>Hapus permanen</DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem className="text-destructive" onSelect={() => act(() => deletePagesAction([id]))}>Pindahkan ke sampah</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
