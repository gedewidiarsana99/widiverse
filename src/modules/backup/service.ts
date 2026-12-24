/**
 * Site backup & restore.
 *
 * A backup is one ZIP file:
 *   manifest.json  – format, version, site, counts, list of stored files
 *   data.json      – every site-scoped row (posts, pages, revisions, taxonomy,
 *                    media, comments, menus, widgets, theme & site settings,
 *                    redirects, stats) plus the authors they refer to
 *   files/<key>    – uploaded files (media, variants, avatars, logos …)
 *
 * Restore replaces the site's content inside one transaction. All IDs are
 * re-generated, so a backup can be restored into the same site, another site
 * or another server. Authors are matched by email/username; missing ones are
 * created as accounts that cannot log in until a password is set.
 * Passwords are never exported; the SMTP password is kept from the current site.
 */
import "server-only";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { strToU8, strFromU8, unzipSync, zipSync, type Zippable } from "fflate";
import bcrypt from "bcryptjs";
import { and, eq, getTableColumns, inArray, or, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/db";
import {
  categories, comments, contentTypes, entries, media, reusableBlocks, subscribers, mediaFolders, menuItems, menus, pages, postAuthors, postCategories, postRevisions, posts, postTags, redirects, roles, series,
  siteMembers, sites, siteSettings, siteStatsDaily, tags, themes, themeSettings, users, widgets,
} from "@/db/schema";
import { storage, storageKeyFromUrl, storageUrlPrefixes } from "@/lib/storage";

export const BACKUP_FORMAT = "modern-cms-backup";
export const BACKUP_VERSION = 1;
/** Refuse archives that would expand beyond this (zip-bomb guard). */
const MAX_UNZIPPED_BYTES = 2 * 1024 ** 3;
const MAX_ENTRIES = 100_000;

const TABLES = {
  series, mediaFolders, media, categories, tags, posts, pages, postRevisions, postCategories, postTags, postAuthors, comments, contentTypes, entries, reusableBlocks, subscribers,
  menus, menuItems, widgets, themeSettings, siteSettings, redirects, siteStatsDaily,
} as const;
type TableName = keyof typeof TABLES;
type Row = Record<string, unknown>;
type Author = { id: string; email: string; username: string; name: string; bio: string | null; avatarUrl: string | null; roleKey: string | null };

export type BackupData = { site: { name: string; description: string | null; themeKey: string }; authors: Author[] } & Record<TableName, Row[]>;
export type BackupManifest = {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  site: { id: string; name: string; slug: string };
  counts: Record<string, number>;
  includesMedia: boolean;
  files: { key: string; url: string }[];
  missingFiles: string[];
};

export class BackupError extends Error {}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

async function collect(siteId: string): Promise<BackupData> {
  const [site] = await db.select().from(sites).where(eq(sites.id, siteId));
  if (!site) throw new BackupError("Situs tidak ditemukan.");
  const by = <T extends PgTable & { siteId: unknown }>(t: T) => db.select().from(t as PgTable).where(eq((t as unknown as { siteId: typeof posts.siteId }).siteId, siteId)) as Promise<Row[]>;
  const [seriesRows, subRows, blockRows, typeRows, entryRows, folderRows, mediaRows, cats, tagRows, postRows, pageRows, revs, comms, menuRows, widgetRows, themeRows, settingRows, redirectRows, stats] = await Promise.all([
    by(series), by(subscribers), by(reusableBlocks), by(contentTypes), by(entries), by(mediaFolders), by(media), by(categories), by(tags), by(posts), by(pages), by(postRevisions), by(comments), by(menus), by(widgets), by(themeSettings), by(siteSettings), by(redirects), by(siteStatsDaily),
  ]);
  const [pc, pt, items, pa] = await Promise.all([
    db.select({ postId: postCategories.postId, categoryId: postCategories.categoryId }).from(postCategories).innerJoin(posts, eq(posts.id, postCategories.postId)).where(eq(posts.siteId, siteId)),
    db.select({ postId: postTags.postId, tagId: postTags.tagId }).from(postTags).innerJoin(posts, eq(posts.id, postTags.postId)).where(eq(posts.siteId, siteId)),
    db.select(getTableColumns(menuItems)).from(menuItems).innerJoin(menus, eq(menus.id, menuItems.menuId)).where(eq(menus.siteId, siteId)),
    db.select(getTableColumns(postAuthors)).from(postAuthors).innerJoin(posts, eq(posts.id, postAuthors.postId)).where(eq(posts.siteId, siteId)),
  ]);

  // Never export secrets.
  for (const r of settingRows) if (r.key === "smtp" && r.value && typeof r.value === "object") r.value = { ...(r.value as Row), password: "" };
  for (const r of settingRows) if (r.key === "antispam" && r.value && typeof r.value === "object") r.value = { ...(r.value as Row), turnstileSecretKey: "" };

  // Authors: site members + anyone referenced by content.
  const referenced = new Set<string>();
  for (const r of [...postRows, ...pageRows]) referenced.add(r.authorId as string);
  for (const r of postRows) if (r.assigneeId) referenced.add(r.assigneeId as string);
  for (const r of pa) referenced.add(r.userId);
  for (const r of revs) if (r.authorId) referenced.add(r.authorId as string);
  for (const r of comms) if (r.userId) referenced.add(r.userId as string);
  for (const r of entryRows) if (r.authorId) referenced.add(r.authorId as string);
  for (const r of mediaRows) if (r.uploaderId) referenced.add(r.uploaderId as string);
  const members = await db.select({ userId: siteMembers.userId, roleKey: roles.key }).from(siteMembers).innerJoin(roles, eq(roles.id, siteMembers.roleId)).where(eq(siteMembers.siteId, siteId));
  const roleOf = new Map(members.map((m) => [m.userId, m.roleKey]));
  const ids = [...new Set([...referenced, ...roleOf.keys()])];
  const authorRows = ids.length
    ? await db.select({ id: users.id, email: users.email, username: users.username, name: users.name, bio: users.bio, avatarUrl: users.avatarUrl }).from(users).where(inArray(users.id, ids))
    : [];

  return {
    site: { name: site.name, description: site.description, themeKey: site.themeKey },
    authors: authorRows.map((u) => ({ ...u, roleKey: roleOf.get(u.id) ?? null })),
    series: seriesRows, subscribers: subRows, reusableBlocks: blockRows, contentTypes: typeRows, entries: entryRows, mediaFolders: folderRows, media: mediaRows, categories: cats, tags: tagRows, posts: postRows, pages: pageRows, postRevisions: revs,
    postCategories: pc, postTags: pt, postAuthors: pa, comments: comms, menus: menuRows, menuItems: items, widgets: widgetRows,
    themeSettings: themeRows, siteSettings: settingRows, redirects: redirectRows, siteStatsDaily: stats,
  };
}

/** Every storage file referenced anywhere in the data (media, variants, avatars, logos, inline images). */
function referencedFiles(json: string): { key: string; url: string }[] {
  const found = new Map<string, string>();
  for (const prefix of storageUrlPrefixes()) {
    const re = new RegExp(`${prefix.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}[^"'\\s)<>\\\\]+`, "g");
    for (const m of json.match(re) ?? []) {
      const url = m.split(/[?#]/)[0];
      const key = storageKeyFromUrl(url);
      if (key && !found.has(key)) found.set(key, url);
    }
  }
  return [...found].map(([key, url]) => ({ key, url }));
}

export async function createBackup(siteId: string, opts: { includeMedia?: boolean; /** Leave all media out when it would exceed this. */ maxMediaBytes?: number } = {}) {
  let includeMedia = opts.includeMedia ?? true;
  let mediaSkipped = false;
  let mediaBytes = 0;
  const data = await collect(siteId);
  const [site] = await db.select({ id: sites.id, name: sites.name, slug: sites.slug }).from(sites).where(eq(sites.id, siteId));
  const dataJson = JSON.stringify(data);
  const zip: Zippable = {};
  let files: BackupManifest["files"] = [];
  const missingFiles: string[] = [];
  if (includeMedia) {
    for (const f of referencedFiles(dataJson)) {
      const body = await storage().get(f.key);
      if (!body) { missingFiles.push(f.key); continue; }
      mediaBytes += body.length;
      if (opts.maxMediaBytes && mediaBytes > opts.maxMediaBytes) {
        for (const k of Object.keys(zip)) delete zip[k];
        files = [];
        includeMedia = false;
        mediaSkipped = true;
        break;
      }
      zip[`files/${f.key}`] = [body, { level: 0 }]; // images are already compressed
      files.push(f);
    }
  }
  const counts = Object.fromEntries(Object.entries(data).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, (v as unknown[]).length]));
  const manifest: BackupManifest = { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: new Date().toISOString(), site, counts, includesMedia: includeMedia, files, missingFiles };
  zip["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  zip["data.json"] = [strToU8(dataJson), { level: 6 }];
  const bytes = zipSync(zip);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "").replace(/^(\d{8})/, "$1-");
  return { bytes, manifest, mediaSkipped, filename: `backup-${site.slug}-${stamp}.zip` };
}

/* ------------------------------------------------------------------ */
/* Server-side copies (scheduled backups, safety copy before a restore) */
/* ------------------------------------------------------------------ */

const backupDir = (siteId: string) => path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.BACKUP_DIR ?? "./storage/backups", siteId);
const SAVED_NAME = /^[a-z0-9-]+\.zip$/;

export async function saveBackupCopy(siteId: string, filename: string, bytes: Uint8Array) {
  const dir = backupDir(siteId);
  await mkdir(dir, { recursive: true });
  // Written under another name first, so a full disk never leaves a broken .zip behind.
  const tmp = path.join(dir, `${filename}.tmp`);
  try {
    await writeFile(tmp, bytes, { mode: 0o600 });
    await rename(tmp, path.join(dir, filename));
  } catch (e) {
    await unlink(tmp).catch(() => undefined);
    throw e;
  }
}

/** Last automatic backup attempt (src/modules/backup/auto.ts). */
export type AutoBackupStatus = { startedAt: string; finishedAt: string | null; lastSlot: number | null; lastOkAt: string | null; error: string | null; warnings: string[] };
const statusFile = (siteId: string) => path.join(backupDir(siteId), "auto-status.json");

export async function readBackupStatus(siteId: string): Promise<AutoBackupStatus | null> {
  try {
    return JSON.parse(await readFile(statusFile(siteId), "utf8")) as AutoBackupStatus;
  } catch {
    return null;
  }
}

export async function writeBackupStatus(siteId: string, status: AutoBackupStatus) {
  await mkdir(backupDir(siteId), { recursive: true });
  await writeFile(statusFile(siteId), JSON.stringify(status));
}

export async function listSavedBackups(siteId: string) {
  try {
    const dir = backupDir(siteId);
    const names = (await readdir(dir)).filter((n) => SAVED_NAME.test(n));
    const out = await Promise.all(names.map(async (name) => {
      const st = await stat(path.join(dir, name)); // Stats fields are getters: read them explicitly
      return { name, size: st.size, createdAt: st.mtime };
    }));
    return out.sort((a, b) => +b.createdAt - +a.createdAt);
  } catch {
    return [];
  }
}

export async function readSavedBackup(siteId: string, name: string) {
  if (!SAVED_NAME.test(name)) return null;
  return readFile(path.join(backupDir(siteId), name)).catch(() => null);
}

export async function deleteSavedBackup(siteId: string, name: string) {
  if (!SAVED_NAME.test(name)) return;
  await unlink(path.join(backupDir(siteId), name)).catch(() => undefined);
}

/* ------------------------------------------------------------------ */
/* Import                                                              */
/* ------------------------------------------------------------------ */

const manifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().min(1).max(BACKUP_VERSION, "Backup dibuat oleh versi CMS yang lebih baru."),
  createdAt: z.string(),
  site: z.object({ name: z.string(), slug: z.string() }).loose(),
  files: z.array(z.object({ key: z.string(), url: z.string() })).default([]),
}).loose();
const rows = z.array(z.record(z.string(), z.unknown())).default([]);
const dataSchema = z.object({
  site: z.object({ name: z.string(), description: z.string().nullable().optional(), themeKey: z.string() }).loose(),
  authors: z.array(z.object({ id: z.string(), email: z.string(), username: z.string(), name: z.string(), bio: z.string().nullable().optional(), avatarUrl: z.string().nullable().optional(), roleKey: z.string().nullable().optional() })).default([]),
  ...Object.fromEntries(Object.keys(TABLES).map((k) => [k, rows])),
}).loose();

const DATE_FIELDS = new Set(["createdAt", "updatedAt", "publishedAt", "deletedAt", "confirmedAt", "unsubscribedAt"]);
const MIME: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", avif: "image/avif", svg: "image/svg+xml", pdf: "application/pdf", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", ogg: "audio/ogg", zip: "application/zip", txt: "text/plain", csv: "text/csv" };

export type RestoreReport = { counts: Record<string, number>; files: number; createdUsers: string[]; safetyBackup: string | null; warnings: string[] };

type Ctx = { site: { id: string }; user: { id: string; isSuperAdmin: boolean }; role: { level: number } };

/** Reads and checks an uploaded archive without changing anything. */
export function inspectBackup(bytes: Uint8Array) {
  let total = 0;
  let entries = 0;
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes, {
      filter: (f) => {
        entries++;
        total += f.originalSize;
        if (entries > MAX_ENTRIES || total > MAX_UNZIPPED_BYTES) throw new BackupError("Arsip terlalu besar.");
        return f.name === "manifest.json" || f.name === "data.json" || (f.name.startsWith("files/") && !f.name.endsWith("/"));
      },
    });
  } catch (e) {
    throw e instanceof BackupError ? e : new BackupError("File bukan arsip backup ZIP yang valid.");
  }
  if (!unzipped["manifest.json"] || !unzipped["data.json"]) throw new BackupError("manifest.json atau data.json tidak ada di dalam arsip.");
  const parsed = manifestSchema.safeParse(JSON.parse(strFromU8(unzipped["manifest.json"])));
  if (!parsed.success) throw new BackupError(parsed.error.issues[0]?.message.includes("lebih baru") ? parsed.error.issues[0].message : "Ini bukan file backup Modern CMS.");
  return { manifest: parsed.data, unzipped };
}

export async function restoreBackup(ctx: Ctx, bytes: Uint8Array, opts: { safetyBackup?: boolean } = {}): Promise<RestoreReport> {
  const siteId = ctx.site.id;
  const { manifest, unzipped } = inspectBackup(bytes);
  const warnings: string[] = [];

  // 1. Safety copy of the current state, kept on the server (not public).
  let safetyBackup: string | null = null;
  if (opts.safetyBackup !== false) {
    try {
      const b = await createBackup(siteId);
      safetyBackup = b.filename.replace(/^backup-/, "otomatis-sebelum-restore-");
      await saveBackupCopy(siteId, safetyBackup, b.bytes);
    } catch {
      safetyBackup = null;
      warnings.push("Backup otomatis sebelum restore tidak bisa disimpan di server (mis. hosting tanpa disk). Restore tetap dilanjutkan.");
    }
  }

  // 2. Files back into storage; remember URLs that changed (e.g. local → S3).
  let dataText = strFromU8(unzipped["data.json"]);
  const urlOf = new Map(manifest.files.map((f) => [f.key, f.url]));
  const restoredKeys = new Set<string>();
  let fileCount = 0;
  for (const [name, body] of Object.entries(unzipped)) {
    if (!name.startsWith("files/")) continue;
    const key = name.slice(6);
    const ext = key.split(".").pop()?.toLowerCase() ?? "";
    let url: string;
    try {
      url = await storage().put(key, Buffer.from(body), MIME[ext] ?? "application/octet-stream");
    } catch {
      warnings.push(`File dilewati: ${key}`);
      continue;
    }
    restoredKeys.add(key);
    fileCount++;
    const old = urlOf.get(key);
    if (old && old !== url) dataText = dataText.split(JSON.stringify(old).slice(1, -1)).join(JSON.stringify(url).slice(1, -1));
  }

  const parsedData = dataSchema.safeParse(JSON.parse(dataText));
  if (!parsedData.success) throw new BackupError("Isi data.json tidak valid.");
  const data = parsedData.data as unknown as BackupData;

  // 3. Authors → local users.
  const roleRows = await db.select().from(roles);
  const roleByKey = new Map(roleRows.map((r) => [r.key, r]));
  const maxLevel = ctx.user.isSuperAdmin ? 80 : Math.min(ctx.role.level, 80); // never grant super admin via restore
  const userMap = new Map<string, string>();
  const createdUsers: string[] = [];
  for (const a of data.authors) {
    const email = a.email.trim().toLowerCase();
    const [found] = await db.select({ id: users.id }).from(users).where(or(sql`lower(${users.email}) = ${email}`, eq(users.username, a.username))).limit(1);
    let uid = found?.id;
    if (!uid) {
      let username = a.username.replace(/[^a-z0-9_.-]/gi, "").slice(0, 40) || "penulis";
      for (let n = 2; (await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1)).length; n++) username = `${a.username.slice(0, 36)}${n}`;
      const [row] = await db.insert(users).values({
        email, username, name: a.name.slice(0, 120) || username, bio: a.bio ?? null, avatarUrl: a.avatarUrl ?? null,
        passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), 10), // unusable until an admin sets a password
      }).returning({ id: users.id });
      uid = row.id;
      createdUsers.push(`${a.name} <${email}>`);
    }
    userMap.set(a.id, uid);
    if (a.roleKey) {
      const wanted = roleByKey.get(a.roleKey);
      const role = wanted && wanted.level <= maxLevel ? wanted : roleByKey.get("author");
      if (role) await db.insert(siteMembers).values({ siteId, userId: uid, roleId: role.id }).onConflictDoNothing();
    }
  }
  const userRef = (id: unknown, fallback: string | null) => (typeof id === "string" && userMap.get(id)) || fallback;

  // 4. New IDs for every row that has one.
  const idMap = new Map<string, string>();
  for (const t of ["series", "subscribers", "reusableBlocks", "contentTypes", "entries", "mediaFolders", "media", "categories", "tags", "posts", "pages", "postRevisions", "comments", "menus", "menuItems", "widgets", "redirects"] as const)
    for (const r of data[t]) if (typeof r.id === "string") idMap.set(r.id, randomUUID());
  const ref = (id: unknown) => (typeof id === "string" ? idMap.get(id) ?? null : null);

  const clean = (table: PgTable, r: Row, patch: Row): Row => {
    const cols = Object.keys(getTableColumns(table));
    const out: Row = {};
    for (const c of cols) {
      if (!(c in r) && !(c in patch)) continue;
      let v = c in patch ? patch[c] : r[c];
      if (DATE_FIELDS.has(c) && typeof v === "string") v = new Date(v);
      out[c] = v;
    }
    return out;
  };

  const me = ctx.user.id;
  const mapped: Partial<Record<TableName, Row[]>> = {
    series: data.series.map((r) => clean(series, r, { id: ref(r.id), siteId })),
    mediaFolders: data.mediaFolders.map((r) => clean(mediaFolders, r, { id: ref(r.id), siteId, parentId: ref(r.parentId) })),
    media: data.media.map((r) => clean(media, r, { id: ref(r.id), siteId, uploaderId: userRef(r.uploaderId, null), folderId: ref(r.folderId) })),
    categories: data.categories.map((r) => clean(categories, r, { id: ref(r.id), siteId, parentId: ref(r.parentId), imageId: ref(r.imageId) })),
    tags: data.tags.map((r) => clean(tags, r, { id: ref(r.id), siteId })),
    posts: data.posts.map((r) => clean(posts, r, { id: ref(r.id), siteId, authorId: userRef(r.authorId, me), assigneeId: userRef(r.assigneeId, null), featuredImageId: ref(r.featuredImageId), seriesId: ref(r.seriesId) })),
    pages: data.pages.map((r) => clean(pages, r, { id: ref(r.id), siteId, authorId: userRef(r.authorId, me), parentId: ref(r.parentId), featuredImageId: ref(r.featuredImageId) })),
    postRevisions: data.postRevisions.filter((r) => ref(r.entityId)).map((r) => clean(postRevisions, r, { id: ref(r.id), siteId, entityId: ref(r.entityId), authorId: userRef(r.authorId, null) })),
    postCategories: data.postCategories.filter((r) => ref(r.postId) && ref(r.categoryId)).map((r) => ({ postId: ref(r.postId), categoryId: ref(r.categoryId) })),
    postTags: data.postTags.filter((r) => ref(r.postId) && ref(r.tagId)).map((r) => ({ postId: ref(r.postId), tagId: ref(r.tagId) })),
    // Two source users can map to one local user: keep each (post, user) pair once.
    postAuthors: [...new Map(data.postAuthors.filter((r) => ref(r.postId) && userRef(r.userId, null)).map((r) => [`${ref(r.postId)}:${userRef(r.userId, null)}`, { postId: ref(r.postId), userId: userRef(r.userId, null), position: Number(r.position) || 0 }])).values()],
    comments: data.comments.filter((r) => ref(r.postId)).map((r) => clean(comments, r, { id: ref(r.id), siteId, postId: ref(r.postId), parentId: ref(r.parentId), userId: userRef(r.userId, null) })),
    menus: data.menus.map((r) => clean(menus, r, { id: ref(r.id), siteId })),
    menuItems: data.menuItems.filter((r) => ref(r.menuId)).map((r) => clean(menuItems, r, { id: ref(r.id), menuId: ref(r.menuId), parentId: ref(r.parentId) })),
    widgets: data.widgets.map((r) => {
      const st = (r.settings ?? {}) as Record<string, unknown>;
      return clean(widgets, r, { id: ref(r.id), siteId, ...(st.blockId ? { settings: { ...st, blockId: ref(st.blockId) ?? undefined } } : {}) });
    }),
    reusableBlocks: data.reusableBlocks.map((r) => clean(reusableBlocks, r, { id: ref(r.id), siteId })),
    subscribers: data.subscribers.map((r) => clean(subscribers, r, { id: ref(r.id), siteId })),
    themeSettings: data.themeSettings.map((r) => clean(themeSettings, r, { siteId, updatedAt: new Date() })),
    siteSettings: data.siteSettings.map((r) => clean(siteSettings, r, { siteId, updatedAt: new Date() })),
    redirects: data.redirects.map((r) => clean(redirects, r, { id: ref(r.id), siteId })),
    contentTypes: data.contentTypes.map((r) => clean(contentTypes, r, { id: ref(r.id), siteId })),
    entries: data.entries.filter((r) => ref(r.typeId)).map((r) => clean(entries, r, { id: ref(r.id), siteId, typeId: ref(r.typeId), authorId: userRef(r.authorId, null), featuredImageId: ref(r.featuredImageId) })),
    siteStatsDaily: data.siteStatsDaily.map((r) => clean(siteStatsDaily, r, { siteId })),
  };

  // Keep the current SMTP password (it is never exported).
  const [smtpNow] = await db.select().from(siteSettings).where(and(eq(siteSettings.siteId, siteId), eq(siteSettings.key, "smtp")));
  const currentPass = (smtpNow?.value as Row | undefined)?.password;
  for (const r of mapped.siteSettings!) if (r.key === "smtp" && r.value && typeof r.value === "object" && currentPass && !(r.value as Row).password) r.value = { ...(r.value as Row), password: currentPass };
  // Same for the Turnstile secret key.
  const [antiNow] = await db.select().from(siteSettings).where(and(eq(siteSettings.siteId, siteId), eq(siteSettings.key, "antispam")));
  const currentTs = (antiNow?.value as Row | undefined)?.turnstileSecretKey;
  for (const r of mapped.siteSettings!) if (r.key === "antispam" && r.value && typeof r.value === "object" && currentTs && !(r.value as Row).turnstileSecretKey) r.value = { ...(r.value as Row), turnstileSecretKey: currentTs };

  const oldMedia = await db.select({ storageKey: media.storageKey, url: media.url, variants: media.variants }).from(media).where(eq(media.siteId, siteId));
  const [themeOk] = await db.select({ key: themes.key }).from(themes).where(eq(themes.key, data.site.themeKey));

  // 5. Replace everything in one transaction.
  await db.transaction(async (tx) => {
    await tx.delete(comments).where(eq(comments.siteId, siteId));
    await tx.delete(postRevisions).where(eq(postRevisions.siteId, siteId));
    await tx.delete(posts).where(eq(posts.siteId, siteId)); // cascades post_categories / post_tags
    await tx.delete(series).where(eq(series.siteId, siteId));
    await tx.delete(pages).where(eq(pages.siteId, siteId));
    await tx.delete(categories).where(eq(categories.siteId, siteId));
    await tx.delete(tags).where(eq(tags.siteId, siteId));
    await tx.delete(menus).where(eq(menus.siteId, siteId)); // cascades menu_items
    await tx.delete(widgets).where(eq(widgets.siteId, siteId));
    await tx.delete(themeSettings).where(eq(themeSettings.siteId, siteId));
    await tx.delete(siteSettings).where(eq(siteSettings.siteId, siteId));
    await tx.delete(redirects).where(eq(redirects.siteId, siteId));
    await tx.delete(siteStatsDaily).where(eq(siteStatsDaily.siteId, siteId));
    await tx.delete(contentTypes).where(eq(contentTypes.siteId, siteId)); // cascades entries
    await tx.delete(reusableBlocks).where(eq(reusableBlocks.siteId, siteId));
    await tx.delete(subscribers).where(eq(subscribers.siteId, siteId)); // cascades campaign deliveries
    await tx.delete(media).where(eq(media.siteId, siteId));
    await tx.delete(mediaFolders).where(eq(mediaFolders.siteId, siteId));
    const order: TableName[] = ["series", "mediaFolders", "media", "categories", "tags", "posts", "pages", "postRevisions", "postCategories", "postTags", "postAuthors", "comments", "menus", "menuItems", "widgets", "themeSettings", "siteSettings", "redirects", "siteStatsDaily", "contentTypes", "entries", "reusableBlocks", "subscribers"];
    for (const t of order) {
      const list = mapped[t] ?? [];
      for (let i = 0; i < list.length; i += 200) await tx.insert(TABLES[t]).values(list.slice(i, i + 200) as never);
    }
    await tx.update(sites).set({ ...(themeOk ? { themeKey: data.site.themeKey } : {}), description: data.site.description ?? null, updatedAt: new Date() }).where(eq(sites.id, siteId));
  });
  if (!themeOk) warnings.push(`Tema "${data.site.themeKey}" tidak ada di server ini; tema aktif tidak diubah.`);

  // 6. Remove files of the replaced media that the backup did not bring back.
  for (const m of oldMedia) {
    const keys = [m.storageKey, ...m.variants.map((v) => storageKeyFromUrl(v.url)).filter((k): k is string => !!k)];
    for (const k of keys) if (!restoredKeys.has(k)) await storage().delete(k).catch(() => undefined);
  }
  if (!manifest.files.length && data.media.length) warnings.push("Backup ini tidak berisi file media; hanya datanya yang dipulihkan.");

  const counts = Object.fromEntries(Object.entries(mapped).map(([k, v]) => [k, v?.length ?? 0]));
  return { counts, files: fileCount, createdUsers, safetyBackup, warnings };
}
