import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/rbac";
import { LoginForm } from "./login-form";
import { adminUrl, loginPath } from "@/lib/admin-path";
import { AuthShell } from "./shell";

export const metadata: Metadata = { title: "Masuk", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
  // Checked against the database (not just the cookie): a session whose user was
  // removed or disabled must still be able to sign in again instead of looping.
  if (await getAdminContext()) redirect(adminUrl("/admin"));
  const { callbackUrl } = await searchParams;
  const safe = callbackUrl?.startsWith("/") && !callbackUrl.startsWith("//") ? callbackUrl : adminUrl("/admin");
  return (
    <AuthShell title="Masuk ke Dashboard" subtitle="Kelola konten website Anda">
      <LoginForm callbackUrl={safe} forgotUrl={`${loginPath()}/lupa-sandi`} />
    </AuthShell>
  );
}
