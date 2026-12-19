import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { tags } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { deleteTagAction, saveTagAction } from "@/modules/taxonomy/actions";
import { PageHeader } from "@/components/admin/page-header";
import { TermManager } from "../categories/term-manager";

export const metadata = { title: "Tag" };

export default async function TagsPage() {
  const ctx = await requireAdmin("taxonomy.manage");
  const terms = await db
    .select({ id: tags.id, name: tags.name, slug: tags.slug, description: tags.description, count: sql<number>`(select count(*)::int from post_tags pt where pt.tag_id = "tags"."id")` })
    .from(tags)
    .where(eq(tags.siteId, ctx.site.id))
    .orderBy(asc(tags.name));
  return (
    <>
      <PageHeader title="Tag" description="Tag membantu pembaca menemukan topik terkait." />
      <TermManager kind="tag" terms={terms} save={saveTagAction} remove={deleteTagAction} />
    </>
  );
}
