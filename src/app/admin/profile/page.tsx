import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Profil" };

export default async function ProfilePage() {
  const ctx = await requireAdmin();
  const [u] = await db.select().from(users).where(eq(users.id, ctx.user.id));
  return (
    <>
      <PageHeader title="Profil saya" description={`${u.email} · ${ctx.role.name}`} />
      <ProfileForm initial={{ name: u.name, bio: u.bio ?? "" }} avatarUrl={u.avatarUrl} />
    </>
  );
}
