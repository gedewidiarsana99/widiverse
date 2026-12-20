/** "Kembali ke beranda" button shown at the end of every post and page. */
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function BackHome() {
  return (
    <nav className="back-home-wrap" aria-label="Navigasi">
      <Link href="/" className="back-home"><ArrowLeft className="size-4" aria-hidden /> Kembali ke beranda</Link>
    </nav>
  );
}
