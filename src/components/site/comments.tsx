import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { comments } from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { antispamProps } from "@/lib/antispam";
import { CommentForm } from "./comment-form";

type C = typeof comments.$inferSelect;

export async function Comments({ siteId, postId, allow, publishedAt }: { siteId: string; postId: string; allow: boolean; publishedAt: Date | null }) {
  const s = await getSettings(siteId);
  if (!s.comments.enabled) return null;
  const rows = await db.select().from(comments).where(and(eq(comments.postId, postId), eq(comments.status, "approved"))).orderBy(asc(comments.createdAt));
  const closed = !allow || (s.comments.closeAfterDays > 0 && !!publishedAt && Date.now() - publishedAt.getTime() > s.comments.closeAfterDays * 86400000);
  const children = (id: string | null) => rows.filter((r) => (r.parentId ?? null) === id);
  // One token per render: a reply form and the main form can share it.
  const antispam = antispamProps(s.antispam, "comments");
  const fmt = new Intl.DateTimeFormat(s.general.language === "en" ? "en-US" : "id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: s.general.timezone });

  const Item = ({ c, depth }: { c: C; depth: number }) => (
    <li className="space-y-3">
      <div className="rounded-xl border p-4">
        <div className="flex items-center gap-2 text-sm">
          <span className="flex size-7 items-center justify-center rounded-full bg-[var(--primary)]/15 text-xs font-bold text-[var(--primary)]">{c.authorName.slice(0, 1).toUpperCase()}</span>
          {/* Names are never links: commenter websites are not shown, to give link spammers nothing to gain. */}
          <span className="font-semibold">{c.authorName}</span>
          <time className="text-xs text-[var(--t-muted)]">{fmt.format(c.createdAt)}</time>
        </div>
        <p className="mt-2 whitespace-pre-line text-[15px]">{c.content}</p>
        {!closed && s.comments.nested && depth < 3 && <CommentForm postId={postId} parentId={c.id} compact requireNameEmail={s.comments.requireNameEmail} antispam={antispam} />}
      </div>
      {children(c.id).length > 0 && <ul className="ml-4 space-y-3 border-l pl-4 sm:ml-8">{children(c.id).map((r) => <Item key={r.id} c={r} depth={depth + 1} />)}</ul>}
    </li>
  );

  return (
    <section id="comments" className="mt-14 border-t pt-10">
      <h2 className="mb-6 text-xl font-bold">{rows.length} Komentar</h2>
      {rows.length > 0 && <ul className="mb-10 space-y-4">{children(null).map((c) => <Item key={c.id} c={c} depth={0} />)}</ul>}
      {closed ? <p className="text-sm text-[var(--t-muted)]">Komentar ditutup.</p> : <CommentForm postId={postId} requireNameEmail={s.comments.requireNameEmail} antispam={antispam} />}
    </section>
  );
}
