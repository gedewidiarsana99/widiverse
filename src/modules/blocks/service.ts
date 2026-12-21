/**
 * Reusable blocks: content written once and placed in many posts/pages with
 * the shortcode [blok:key], or in a sidebar/footer as a "Blok" widget.
 * Blocks are expanded at render time, so editing a block updates every place
 * it is used. Block content is sanitized when saved; blocks inside blocks are
 * not expanded (no loops).
 */
import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { reusableBlocks } from "@/db/schema";

export const BLOCK_SHORTCODE = /\[blok:([a-z0-9][a-z0-9-]{0,59})\]/g;

/** Replaces [blok:key] (also when it is the only thing in a paragraph) with the block's HTML. */
export async function expandBlocks(siteId: string, html: string) {
  const keys = [...new Set([...html.matchAll(BLOCK_SHORTCODE)].map((m) => m[1]))];
  if (!keys.length) return html;
  const rows = await db.select({ key: reusableBlocks.key, content: reusableBlocks.content }).from(reusableBlocks).where(and(eq(reusableBlocks.siteId, siteId), inArray(reusableBlocks.key, keys)));
  const map = new Map(rows.map((r) => [r.key, `<div class="cms-block cms-block--${r.key}">${r.content.replace(BLOCK_SHORTCODE, "")}</div>`]));
  return html
    .replace(/<p[^>]*>\s*\[blok:([a-z0-9][a-z0-9-]{0,59})\]\s*<\/p>/g, (_m, k: string) => map.get(k) ?? "")
    .replace(BLOCK_SHORTCODE, (_m, k: string) => map.get(k) ?? "");
}

export async function getBlockHtml(siteId: string, id: string) {
  const [b] = await db.select({ key: reusableBlocks.key, content: reusableBlocks.content }).from(reusableBlocks).where(and(eq(reusableBlocks.siteId, siteId), eq(reusableBlocks.id, id)));
  return b ? `<div class="cms-block cms-block--${b.key}">${b.content.replace(BLOCK_SHORTCODE, "")}</div>` : null;
}
