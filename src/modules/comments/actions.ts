"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { headers } from "next/headers";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, posts, users } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";
import { rateLimit } from "@/lib/rate-limit";
import { plainText } from "@/lib/sanitize";
import { auth } from "@/auth";
import type { ActionResult } from "@/lib/utils";

/* ---------------- Email notification ---------------- */

async function notifyNewComment(
  siteId: string,
  post: { postId: string; postTitle: string; postSlug: string; postPublishedAt: Date | null; authorId: string | null },
  c: { id: string; name: string; content: string; status: "pending" | "approved"; commenterId: string | null },
) {
  const settings = await getSettings(siteId);
  const to = new Set<string>();
  if (settings.comments.notifyAuthor && post.authorId && post.authorId !== c.commenterId) {
    const [a] = await db.select({ email: users.email }).from(users).where(eq(users.id, post.authorId)).limit(1);
    if (a?.email) to.add(a.email.toLowerCase());
  }
  if (settings.comments.notifyEmail) to.add(settings.comments.notifyEmail.toLowerCase());
  if (!to.size) return;
  const { mailConfigured, sendMail, emailTemplate } = await import("@/lib/mail");
  if (!(await mailConfigured(siteId)) && process.env.NODE_ENV === "production") return;
  const { getPublicBaseUrl } = await import("@/lib/site-url");
  const { postPath } = await import("@/lib/permalink");
  const { adminUrl } = await import("@/lib/admin-path");
  const base = await getPublicBaseUrl(siteId);
  const pending = c.status === "pending";
  const { html, text } = emailTemplate({
    siteName: settings.general.siteName,
    heading: pending ? "Komentar baru menunggu moderasi" : "Komentar baru",
    paragraphs: [`${c.name} berkomentar di “${post.postTitle}”:`],
    quote: c.content.length > 1200 ? `${c.content.slice(0, 1200)}…` : c.content,
    button: pending
      ? { label: "Moderasi komentar", url: `${base}${adminUrl("/admin/comments")}?status=pending` }
      : { label: "Lihat komentar", url: `${base}${postPath({ slug: post.postSlug, publishedAt: post.postPublishedAt }, settings.writing.permalinkStructure)}#comments` },
    footer: "Notifikasi ini bisa dimatikan di Pengaturan → Komentar.",
  });
  for (const addr of to) await sendMail(siteId, { to: addr, subject: `${pending ? "[Moderasi] " : ""}Komentar baru di “${post.postTitle}”`, text, html });
}

/* ---------------- Public: submit comment ---------------- */

/** URLs, www.… and bare domains such as contoh.com / jasa-seo.co.id. */
const LINK_SRC = String.raw`(?:https?:\/\/|www\.)\S+|\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|biz|xyz|online|site|store|shop|top|club|io|co|id|me|link|click|live|app|dev|ru|cn)(?:\.[a-z]{2})?\b`;
const LINK_RE = new RegExp(LINK_SRC, "gi");
const LINK_RE_ONE = new RegExp(LINK_SRC, "i");

const submitSchema = z.object({
  postId: z.uuid(),
  parentId: z.union([z.uuid(), z.literal("")]).optional(),
  name: z.string().trim().max(80).optional().default(""),
  email: z.union([z.literal(""), z.email()]).optional().default(""),
  content: z.string().trim().min(2, "Komentar terlalu pendek").max(5000),
  website: z.string().max(0).optional(), // honeypot – must stay empty
});

export async function submitCommentAction(_: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = submitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  const v = parsed.data;
  const site = await getPublicSite();
  if (!site) return { ok: false, error: "Situs tidak ditemukan" };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await rateLimit(`comment:${ip}`, 5, 60_000)).ok) return { ok: false, error: "Terlalu banyak komentar. Coba lagi sebentar lagi." };

  const settings = await getSettings(site.id);
  if (!settings.comments.enabled) return { ok: false, error: "Komentar dinonaktifkan." };
  const [post] = await db.select().from(posts).where(and(eq(posts.id, v.postId), eq(posts.siteId, site.id), eq(posts.status, "published")));
  if (!post || !post.allowComments) return { ok: false, error: "Komentar ditutup untuk artikel ini." };
  if (settings.comments.closeAfterDays > 0 && post.publishedAt && Date.now() - post.publishedAt.getTime() > settings.comments.closeAfterDays * 86400000) return { ok: false, error: "Komentar sudah ditutup." };

  const session = await auth();
  const name = plainText(v.name) || session?.user?.name || "";
  const email = v.email || session?.user?.email || "";
  if (settings.comments.requireNameEmail && (!name || !email)) return { ok: false, error: "Nama dan email wajib diisi." };
  const content = plainText(v.content);

  let status: "pending" | "approved" | "spam" = settings.comments.requireApproval ? "pending" : "approved";
  const blocked = settings.comments.blocklist.split("\n").map((w) => w.trim().toLowerCase()).filter(Boolean);
  const hay = `${name} ${email} ${content}`.toLowerCase();
  // Comment text is shown as plain text (links are never clickable), but link
  // drops still need a human look: any link → moderation, a name that is a
  // link/domain or more than 3 links → spam.
  const links = content.match(LINK_RE)?.length ?? 0;
  if (v.website || blocked.some((w) => hay.includes(w)) || LINK_RE_ONE.test(name) || links > 3) status = "spam";
  else if (links > 0 && status === "approved") status = "pending";

  if (v.parentId) {
    const [parent] = await db.select({ id: comments.id }).from(comments).where(and(eq(comments.id, v.parentId), eq(comments.postId, post.id)));
    if (!parent || !settings.comments.nested) return { ok: false, error: "Komentar induk tidak valid." };
  }
  const [created] = await db.insert(comments).values({
    siteId: site.id, postId: post.id, parentId: v.parentId || null, userId: session?.user?.id ?? null,
    authorName: name || "Anonim", authorEmail: email || "anon@invalid", authorUrl: null, content, status,
    ip, userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  }).returning({ id: comments.id });
  revalidatePath("/", "layout");
  if (status !== "spam") {
    const commenterId = session?.user?.id ?? null;
    after(() => notifyNewComment(site.id, { postId: post.id, postTitle: post.title, postSlug: post.slug, postPublishedAt: post.publishedAt, authorId: post.authorId }, { id: created.id, name: name || "Anonim", content, status, commenterId }).catch((e) => console.error("[mail] notifikasi komentar gagal", e)));
  }
  return { ok: true, message: status === "approved" ? "Komentar diterbitkan. Terima kasih!" : "Komentar Anda menunggu moderasi." };
}

/* ---------------- Admin: moderation ---------------- */

export async function moderateCommentsAction(ids: string[], action: "approved" | "pending" | "spam" | "trash" | "delete"): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("comments.moderate");
    const scope = and(eq(comments.siteId, ctx.site.id), inArray(comments.id, ids));
    if (action === "delete") await db.delete(comments).where(scope);
    else await db.update(comments).set({ status: action }).where(scope);
    revalidatePath("/admin/comments");
    revalidatePath("/", "layout");
    return { ok: true, message: action === "delete" ? "Komentar dihapus" : "Status komentar diperbarui" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal" };
  }
}

export async function replyCommentAction(parentId: string, content: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("comments.moderate");
    const text = plainText(content);
    if (text.length < 2) return { ok: false, error: "Balasan terlalu pendek" };
    const [parent] = await db.select().from(comments).where(and(eq(comments.id, parentId), eq(comments.siteId, ctx.site.id)));
    if (!parent) return { ok: false, error: "Komentar tidak ditemukan" };
    await db.update(comments).set({ status: "approved" }).where(eq(comments.id, parentId));
    await db.insert(comments).values({ siteId: ctx.site.id, postId: parent.postId, parentId, userId: ctx.user.id, authorName: ctx.user.name, authorEmail: ctx.user.email, content: text, status: "approved" });
    revalidatePath("/admin/comments");
    revalidatePath("/", "layout");
    return { ok: true, message: "Balasan terkirim" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal" };
  }
}
