/**
 * Reads a Blogger export into plain objects. Supports both formats Blogger
 * has produced:
 *  - classic backup (.xml): entry kind in
 *    <category scheme="http://schemas.google.com/g/2005#kind" term="…#post|#page|#comment">,
 *    labels as <category scheme="http://www.blogger.com/atom/ns#">, drafts in
 *    <app:control><app:draft>yes</app:draft>, comments linked with <thr:in-reply-to>;
 *  - newer backup / Google Takeout (feed.atom): <blogger:type>, <blogger:status>,
 *    <blogger:filename>, <blogger:parent>, labels as plain <category term>.
 */
import { XMLParser } from "fast-xml-parser";

export type BloggerItem = {
  id: string; // Blogger post/page id (digits)
  kind: "post" | "page";
  title: string;
  html: string;
  status: "published" | "draft";
  publishedAt: Date | null;
  updatedAt: Date | null;
  path: string | null; // original path, e.g. /2024/05/judul.html or /p/tentang.html
  labels: string[];
  author: string | null;
  description: string | null;
};

export type BloggerComment = {
  id: string;
  postId: string;
  parentId: string | null;
  author: string;
  html: string;
  status: "approved" | "pending" | "spam";
  publishedAt: Date | null;
};

export type ParsedBlogger = { blogTitle: string; blogUrl: string | null; items: BloggerItem[]; comments: BloggerComment[]; skipped: number };

export class BloggerParseError extends Error {}

type Node = Record<string, unknown>;
const arr = <T = Node>(v: unknown): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? (v as T[]) : [v as T]);
const text = (v: unknown): string => {
  if (v === undefined || v === null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v === "object" && "#text" in (v as Node)) return text((v as Node)["#text"]);
  return "";
};
const attr = (n: unknown, name: string) => (n && typeof n === "object" ? text((n as Node)[`@_${name}`]) : "");
const date = (v: unknown) => {
  const s = text(v);
  const d = s ? new Date(s) : null;
  return d && !Number.isNaN(+d) ? d : null;
};
/** "tag:blogger.com,1999:blog-123.post-456" → "456" (also works for comments/pages). */
const tailId = (s: string) => /(?:post|page|comment)-(\d+)\s*$/.exec(s)?.[1] ?? s.split(/[.:/-]/).pop() ?? s;
const pathOf = (url: string) => {
  try {
    return new URL(url).pathname || null;
  } catch {
    return url.startsWith("/") ? url : null;
  }
};

const KIND_SCHEME = "http://schemas.google.com/g/2005#kind";
const LABEL_SCHEME = "http://www.blogger.com/atom/ns#";

export function parseBlogger(xml: string): ParsedBlogger {
  const parser = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseTagValue: false,
    trimValues: false,
    processEntities: true,
    htmlEntities: false, // Blogger escapes HTML once; decoding HTML entities too would turn &amp;lt; into a real tag
    isArray: (name) => ["entry", "category", "link", "author"].includes(name),
  });
  let doc: Node;
  try {
    doc = parser.parse(xml) as Node;
  } catch {
    throw new BloggerParseError("File bukan XML yang valid.");
  }
  const feed = doc.feed as Node | undefined;
  if (!feed || !Array.isArray(feed.entry)) throw new BloggerParseError("Ini bukan file backup Blogger (tidak ada <feed><entry>).");
  if (!/blogger|blogspot/i.test(xml.slice(0, 5000)) && !arr(feed.entry).some((e) => "type" in e)) throw new BloggerParseError("File XML ini tidak tampak seperti backup Blogger.");

  const blogTitle = text(feed.title).trim() || "Blog";
  const blogUrl = arr(feed.link).map((l) => (attr(l, "rel") === "alternate" ? attr(l, "href") : "")).find(Boolean) ?? null;

  const items: BloggerItem[] = [];
  const comments: BloggerComment[] = [];
  let skipped = 0;

  for (const e of arr(feed.entry)) {
    const cats = arr(e.category);
    const links = arr(e.link);
    // kind
    let kind = text(e.type).toLowerCase(); // new format: POST | PAGE | COMMENT
    if (!kind) {
      const k = cats.find((c) => attr(c, "scheme") === KIND_SCHEME);
      kind = attr(k, "term").split("#").pop()?.toLowerCase() ?? "";
    }
    if (kind !== "post" && kind !== "page" && kind !== "comment") {
      skipped++; // settings, template, layout …
      continue;
    }
    const rawId = text(e.id);
    const statusRaw = text(e.status).toUpperCase(); // LIVE | DRAFT | SCHEDULED | DELETED | SOFT_TRASHED | PENDING | SPAM
    if (statusRaw === "DELETED" || statusRaw === "SOFT_TRASHED") {
      skipped++;
      continue;
    }
    const content = e.content as Node | string | undefined;
    const html = text(content);
    const author = text(arr(e.author)[0]?.name).trim() || null;
    const published = date(e.published) ?? date(e.created);

    if (kind === "comment") {
      const reply = e["in-reply-to"] as Node | undefined;
      const postRef = text(e.parent) || attr(reply, "ref") || attr(reply, "href");
      if (!postRef) {
        skipped++;
        continue;
      }
      // classic format: parent comment via <link rel="related" href=".../comments/default/ID">
      const related = links.find((l) => attr(l, "rel") === "related");
      const parentComment = related ? /comments\/default\/(\d+)/.exec(attr(related, "href"))?.[1] ?? null : null;
      comments.push({
        id: tailId(rawId),
        postId: tailId(postRef),
        parentId: parentComment,
        author: author && author !== "Anonymous" ? author : "Anonim",
        html,
        status: statusRaw === "SPAM" ? "spam" : statusRaw === "PENDING" ? "pending" : "approved",
        publishedAt: published,
      });
      continue;
    }

    const draftCtl = text(((e.control as Node | undefined)?.draft as unknown) ?? "").toLowerCase() === "yes";
    const isDraft = draftCtl || statusRaw === "DRAFT" || statusRaw === "SCHEDULED_DRAFT";
    const alternate = links.find((l) => attr(l, "rel") === "alternate" && (!attr(l, "type") || attr(l, "type") === "text/html"));
    const filename = text(e.filename).trim();
    const labels = cats
      // labels: the Blogger label scheme, no scheme, or any scheme other than the entry-kind one
      .filter((c) => attr(c, "scheme") !== KIND_SCHEME || attr(c, "scheme") === LABEL_SCHEME)
      .map((c) => attr(c, "term").trim())
      .filter((t) => t && !t.startsWith("http"));
    items.push({
      id: tailId(rawId),
      kind,
      title: text(e.title).trim(),
      html,
      status: isDraft ? "draft" : "published",
      publishedAt: published,
      updatedAt: date(e.updated),
      path: filename ? (filename.startsWith("/") ? filename : `/${filename}`) : alternate ? pathOf(attr(alternate, "href")) : null,
      labels: [...new Set(labels)],
      author,
      description: text(e.summary).trim() || null,
    });
  }
  if (!items.length) throw new BloggerParseError("Tidak ada postingan atau laman di file ini.");
  return { blogTitle, blogUrl, items, comments, skipped };
}
