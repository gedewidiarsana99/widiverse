import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { reusableBlocks } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { BlockEditor } from "./block-editor";

export const metadata = { title: "Blok" };

export default async function BlockEditPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin("blocks.manage");
  const { id } = await params;
  let initial = null;
  if (id !== "new") {
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
    const [b] = await db.select().from(reusableBlocks).where(and(eq(reusableBlocks.id, id), eq(reusableBlocks.siteId, ctx.site.id)));
    if (!b) notFound();
    initial = { id: b.id, name: b.name, key: b.key, content: b.content };
  }
  return <BlockEditor key={initial?.id ?? "new"} initial={initial} />;
}
