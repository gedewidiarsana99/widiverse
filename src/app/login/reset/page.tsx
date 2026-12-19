import type { Metadata } from "next";
import { loginPath } from "@/lib/admin-path";
import { verifyResetToken } from "@/modules/users/password-reset";
import { AuthShell } from "../shell";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Kata sandi baru", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const user = await verifyResetToken(token);
  const back = <a href={loginPath()} className="text-primary hover:underline">← Kembali ke halaman masuk</a>;
  if (!user) {
    return (
      <AuthShell title="Link tidak berlaku" footer={back}>
        <div className="space-y-4 text-center text-sm">
          <p className="text-muted-foreground">Link reset kata sandi ini sudah kedaluwarsa, sudah dipakai, atau tidak lengkap.</p>
          <a href={`${loginPath()}/lupa-sandi`} className="inline-block font-medium text-primary hover:underline">Minta link baru</a>
        </div>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Buat kata sandi baru" subtitle={`Untuk akun ${user.email}`} footer={back}>
      <ResetForm token={token} username={user.email} />
    </AuthShell>
  );
}
