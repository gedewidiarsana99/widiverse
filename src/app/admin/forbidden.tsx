import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { adminUrl } from "@/lib/admin-path";

export default function Forbidden() {
  return <EmptyState icon={<ShieldAlert />} title="Akses ditolak" description="Peran Anda tidak memiliki izin untuk membuka halaman ini." action={<Button asChild variant="outline"><Link href={adminUrl("/admin")}>Kembali ke Dashboard</Link></Button>} />;
}
