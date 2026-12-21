/**
 * Multilingual content. A post (or page) has a `language` (null = the site's
 * main language) and a `translationGroup`; posts sharing a group are
 * translations of each other. URLs stay as they are; the language switcher
 * and hreflang tags link the versions together.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { pages, posts } from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { postPath } from "@/lib/permalink";
import { languageLabel, NATIVE_NAMES } from "@/lib/languages";

export type Translation = { language: string; title: string; url: string };

/**
 * Human name of a language code: in Indonesian for the admin ("en" → "Inggris"),
 * or in the language itself for the public switcher (`native`). Known codes come
 * from a fixed table so every server prints the same; others fall back to Intl.
 */
export function languageName(code: string, native = false) {
  const known = native ? NATIVE_NAMES[code] : languageLabel(code);
  if (known && known !== code) return known;
  try {
    return new Intl.DisplayNames([native ? code : "id"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Languages a site can use: its main language first, then the extra ones. */
export async function siteLanguages(siteId: string) {
  const s = await getSettings(siteId);
  const main = s.general.language || "id";
  return { enabled: s.languages.enabled, main, all: [main, ...s.languages.codes.filter((c) => c !== main)], label: s.languages.switcherLabel };
}

/** Normalises a submitted language: null for the main language or an unknown code. */
export async function cleanLanguage(siteId: string, lang: string | null | undefined, current: string | null) {
  if (lang === undefined) return current;
  const l = await siteLanguages(siteId);
  return lang && lang !== l.main && l.all.includes(lang) ? lang : null;
}

/**
 * Works out the translation group after a save. `translationOf` is the id of
 * another post/page of the same kind: undefined keeps the current group, null
 * leaves the group, an id joins that item's group (creating one if needed).
 */
export async function resolveTranslationGroup(kind: "post" | "page", siteId: string, selfId: string | undefined, current: string | null, translationOf: string | null | undefined) {
  if (translationOf === undefined) return current;
  if (translationOf === null || translationOf === selfId) return null;
  const t = kind === "post" ? posts : pages;
  const [target] = await db.select({ id: t.id, group: t.translationGroup }).from(t).where(and(eq(t.id, translationOf), eq(t.siteId, siteId)));
  if (!target) return current;
  if (target.group) return target.group;
  const group = randomUUID();
  await db.update(t).set({ translationGroup: group }).where(eq(t.id, target.id));
  return group;
}

/** Published translations of a post/page (excluding itself). */
export async function listTranslations(kind: "post" | "page", siteId: string, group: string | null, selfId: string): Promise<Translation[]> {
  if (!group) return [];
  const { main } = await siteLanguages(siteId);
  if (kind === "post") {
    const s = await getSettings(siteId);
    const rows = await db.select({ title: posts.title, slug: posts.slug, publishedAt: posts.publishedAt, language: posts.language }).from(posts)
      .where(and(eq(posts.siteId, siteId), eq(posts.translationGroup, group), ne(posts.id, selfId), inArray(posts.status, ["published", "scheduled"]), lte(posts.publishedAt, sql`now()`)));
    return rows.map((r) => ({ language: r.language || main, title: r.title, url: postPath(r, s.writing.permalinkStructure) }));
  }
  const rows = await db.select({ title: pages.title, slug: pages.slug, language: pages.language }).from(pages)
    .where(and(eq(pages.siteId, siteId), eq(pages.translationGroup, group), ne(pages.id, selfId), inArray(pages.status, ["published", "scheduled"]), lte(pages.publishedAt, sql`now()`)));
  return rows.map((r) => ({ language: r.language || main, title: r.title, url: `/${r.slug}` }));
}

/** For the editor: the other members of the group (any status) and candidates to link to. */
export async function translationEditorData(kind: "post" | "page", siteId: string, selfId: string | undefined, group: string | null) {
  const t = kind === "post" ? posts : pages;
  const { main } = await siteLanguages(siteId);
  const [members, candidates] = await Promise.all([
    group ? db.select({ id: t.id, title: t.title, language: t.language, status: t.status }).from(t).where(and(eq(t.siteId, siteId), eq(t.translationGroup, group), selfId ? ne(t.id, selfId) : undefined)) : [],
    db.select({ id: t.id, title: t.title, language: t.language }).from(t).where(and(eq(t.siteId, siteId), ne(t.status, "trash"), selfId ? ne(t.id, selfId) : undefined)).orderBy(desc(t.updatedAt)).limit(300),
  ]);
  return {
    members: members.map((m) => ({ ...m, language: m.language || main })),
    candidates: candidates.map((c) => ({ ...c, language: c.language || main })),
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The language switcher shown above translated content. */
export function switcherHtml(label: string, items: Translation[]) {
  if (!items.length) return "";
  const links = items
    .sort((a, b) => a.language.localeCompare(b.language))
    .map((t) => `<a href="${esc(t.url)}" hreflang="${esc(t.language)}" lang="${esc(t.language)}" title="${esc(t.title)}">${esc(languageName(t.language, true))}</a>`)
    .join("");
  return `<nav class="cms-langs" aria-label="${esc(label)}"><span>${esc(label)}</span>${links}</nav>`;
}

/** Everything the editor's language panel needs, or null when multilingual is off. */
export async function translationPanelData(kind: "post" | "page", siteId: string, selfId: string | undefined, group: string | null) {
  const l = await siteLanguages(siteId);
  if (!l.enabled) return null;
  const { members, candidates } = await translationEditorData(kind, siteId, selfId, group);
  return { main: l.main, all: l.all, names: Object.fromEntries(l.all.map((c) => [c, languageName(c)])), members, candidates };
}
