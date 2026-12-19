import type { Metadata } from "next";
import { loginPath } from "@/lib/admin-path";
import { AuthShell } from "../shell";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Lupa kata sandi", robots: { index: false, follow: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Lupa kata sandi" subtitle="Kami kirimkan link untuk membuat kata sandi baru" footer={<a href={loginPath()} className="text-primary hover:underline">← Kembali ke halaman masuk</a>}>
      <ForgotForm />
    </AuthShell>
  );
}
