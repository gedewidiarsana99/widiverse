/**
 * Database schema (PostgreSQL, Drizzle ORM).
 *
 * Multi-tenant design: every content table carries `site_id` (the tenant id).
 * All queries in `src/modules/**` are scoped by site id, so data from one
 * website never leaks into another. `sites` + `site_domains` map an incoming
 * Host header to a tenant.
 */
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  date,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};

export const postStatus = pgEnum("post_status", [
  "draft",
  "pending",
  "scheduled",
  "published",
  "private",
  "trash",
]);
export const commentStatus = pgEnum("comment_status", ["pending", "approved", "spam", "trash"]);

export type SeoMeta = {
  title?: string;
  description?: string;
  canonical?: string;
  ogImage?: string;
  noindex?: boolean;
  nofollow?: boolean;
  /** Hide ads on this entry (e.g. sensitive topic). */
  noAds?: boolean;
  /** Where an imported entry came from, e.g. "blogger:123" (prevents double imports). */
  importSource?: string;
};

/* ------------------------------------------------------------------ */
/* Tenancy                                                             */
/* ------------------------------------------------------------------ */

export const sites = pgTable("sites", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  themeKey: text("theme_key").notNull().default("default"),
  isDefault: boolean("is_default").notNull().default(false),
  ...timestamps,
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const siteDomains = pgTable(
  "site_domains",
  {
    id: serial("id").primaryKey(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    isPrimary: boolean("is_primary").notNull().default(false),
  },
  (t) => [uniqueIndex("site_domains_domain_uq").on(t.domain), index("site_domains_site_idx").on(t.siteId)],
);

/* ------------------------------------------------------------------ */
/* Users, roles & permissions (RBAC)                                   */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    username: text("username").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    bio: text("bio"),
    avatarUrl: text("avatar_url"),
    isSuperAdmin: boolean("is_super_admin").notNull().default(false),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    /** TOTP secret, AES-GCM encrypted with AUTH_SECRET (src/lib/totp.ts). Set during setup, active once totpEnabledAt is set. */
    totpSecret: text("totp_secret"),
    totpEnabledAt: timestamp("totp_enabled_at", { withTimezone: true }),
    /** Last accepted TOTP time step: a code is never accepted twice. */
    totpLastStep: integer("totp_last_step"),
    /** SHA-256 hashes of unused one-time backup codes. */
    backupCodes: jsonb("backup_codes").$type<string[]>().default([]).notNull(),
    /** Failed sign-ins in a row (any IP); reaching the limit sets lockedUntil. */
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    /** Email notification preferences per category (see src/modules/notifications/types.ts). */
    notifyPrefs: jsonb("notify_prefs").$type<Record<string, boolean>>().default({}).notNull(),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email), uniqueIndex("users_username_uq").on(t.username)],
);

/**
 * One row per sign-in. The JWT carries the row id (`sid`); a revoked or expired
 * row ends that session on its next request (src/auth.ts).
 */
export const userSessions = pgTable(
  "user_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [index("user_sessions_user_idx").on(t.userId, t.createdAt)],
);

export const roles = pgTable("roles", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  /** Higher = more powerful. Used to stop users from granting roles above their own. */
  level: integer("level").notNull().default(0),
});

export const permissions = pgTable("permissions", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  description: text("description"),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: integer("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: integer("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionId] })],
);

/** A user's role inside one website (tenant). */
export const siteMembers = pgTable(
  "site_members",
  {
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: integer("role_id")
      .notNull()
      .references(() => roles.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.userId] }), index("site_members_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ */
/* Media                                                               */
/* ------------------------------------------------------------------ */

export type MediaVariant = { width: number; url: string };

export const mediaFolders = pgTable(
  "media_folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("media_folders_site_idx").on(t.siteId, t.parentId)],
);

export const media = pgTable(
  "media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    uploaderId: uuid("uploader_id").references(() => users.id, { onDelete: "set null" }),
    filename: text("filename").notNull(),
    originalName: text("original_name").notNull(),
    storageKey: text("storage_key").notNull(),
    url: text("url").notNull(),
    mimeType: text("mime_type").notNull(),
    kind: text("kind").notNull(), // image | document | video | audio | other
    size: integer("size").notNull(),
    width: integer("width"),
    height: integer("height"),
    alt: text("alt"),
    title: text("title"),
    caption: text("caption"),
    variants: jsonb("variants").$type<MediaVariant[]>().default([]).notNull(),
    folderId: uuid("folder_id").references(() => mediaFolders.id, { onDelete: "set null" }),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("media_site_created_idx").on(t.siteId, t.createdAt), index("media_site_kind_idx").on(t.siteId, t.kind), index("media_site_folder_idx").on(t.siteId, t.folderId)],
);

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

/** Multi-part tutorials: posts in one series link to each other in order. */
export const series = pgTable(
  "series",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("series_site_name_uq").on(t.siteId, t.name)],
);

export const posts = pgTable(
  "posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    excerpt: text("excerpt"),
    content: text("content").notNull().default(""),
    status: postStatus("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    featuredImageId: uuid("featured_image_id").references(() => media.id, { onDelete: "set null" }),
    allowComments: boolean("allow_comments").notNull().default(true),
    isFeatured: boolean("is_featured").notNull().default(false),
    viewCount: integer("view_count").notNull().default(0),
    seo: jsonb("seo").$type<SeoMeta>().default({}).notNull(),
    /** Editor asked to review this post (editorial workflow). */
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    /** Content language (BCP 47, e.g. "en"); null = the site's main language. */
    language: text("language"),
    /** Posts that are translations of each other share this id. */
    translationGroup: uuid("translation_group"),
    seriesId: uuid("series_id").references(() => series.id, { onDelete: "set null" }),
    /** Position within the series (1 = first part). */
    seriesPart: integer("series_part").notNull().default(1),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("posts_site_slug_uq").on(t.siteId, t.slug),
    index("posts_series_idx").on(t.seriesId, t.seriesPart),
    index("posts_assignee_idx").on(t.assigneeId),
    index("posts_translation_idx").on(t.translationGroup),
    index("posts_site_status_pub_idx").on(t.siteId, t.status, t.publishedAt),
    index("posts_author_idx").on(t.authorId),
    index("posts_site_views_idx").on(t.siteId, t.viewCount),
  ],
);

export const pages = pgTable(
  "pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id),
    parentId: uuid("parent_id"),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    content: text("content").notNull().default(""),
    template: text("template").notNull().default("default"), // default | full-width | landing | contact
    status: postStatus("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    featuredImageId: uuid("featured_image_id").references(() => media.id, { onDelete: "set null" }),
    menuOrder: integer("menu_order").notNull().default(0),
    seo: jsonb("seo").$type<SeoMeta>().default({}).notNull(),
    language: text("language"),
    translationGroup: uuid("translation_group"),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("pages_site_slug_uq").on(t.siteId, t.slug), index("pages_site_status_idx").on(t.siteId, t.status), index("pages_translation_idx").on(t.translationGroup)],
);

/** Co-authors of a post (besides posts.author_id); they may edit it and appear in the byline. */
export const postAuthors = pgTable(
  "post_authors",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] }), index("post_authors_user_idx").on(t.userId)],
);

/** Internal editorial notes on a post (never shown publicly). */
export const postNotes = pgTable(
  "post_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("post_notes_post_idx").on(t.postId, t.createdAt)],
);

/* Custom content types ("Produk", "Event", "Portofolio" …) and their entries. */

export type ContentFieldDef = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "url" | "email" | "image" | "select" | "boolean";
  required?: boolean;
  options?: string[];
  help?: string;
};

export const contentTypes = pgTable(
  "content_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    /** URL prefix, e.g. "produk" → /produk and /produk/<slug>. */
    key: text("key").notNull(),
    name: text("name").notNull(),
    singular: text("singular").notNull(),
    description: text("description"),
    fields: jsonb("fields").$type<ContentFieldDef[]>().default([]).notNull(),
    hasArchive: boolean("has_archive").notNull().default(true),
    ...timestamps,
  },
  (t) => [uniqueIndex("content_types_site_key_uq").on(t.siteId, t.key)],
);

export const entries = pgTable(
  "entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    typeId: uuid("type_id")
      .notNull()
      .references(() => contentTypes.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    excerpt: text("excerpt"),
    content: text("content").notNull().default(""),
    status: postStatus("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    featuredImageId: uuid("featured_image_id").references(() => media.id, { onDelete: "set null" }),
    fields: jsonb("fields").$type<Record<string, unknown>>().default({}).notNull(),
    seo: jsonb("seo").$type<SeoMeta>().default({}).notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("entries_type_slug_uq").on(t.typeId, t.slug), index("entries_site_type_status_idx").on(t.siteId, t.typeId, t.status, t.publishedAt)],
);

export const postRevisions = pgTable(
  "post_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(), // post | page
    entityId: uuid("entity_id").notNull(),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    excerpt: text("excerpt"),
    content: text("content").notNull(),
    isAutosave: boolean("is_autosave").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("revisions_entity_idx").on(t.entityType, t.entityId, t.createdAt)],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    imageId: uuid("image_id").references(() => media.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("categories_site_slug_uq").on(t.siteId, t.slug), index("categories_parent_idx").on(t.parentId)],
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    ...timestamps,
  },
  (t) => [uniqueIndex("tags_site_slug_uq").on(t.siteId, t.slug)],
);

export const postCategories = pgTable(
  "post_categories",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.postId, t.categoryId] }), index("post_categories_cat_idx").on(t.categoryId)],
);

export const postTags = pgTable(
  "post_tags",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.postId, t.tagId] }), index("post_tags_tag_idx").on(t.tagId)],
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    authorName: text("author_name").notNull(),
    authorEmail: text("author_email").notNull(),
    authorUrl: text("author_url"),
    content: text("content").notNull(),
    status: commentStatus("status").notNull().default("pending"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("comments_site_status_idx").on(t.siteId, t.status, t.createdAt), index("comments_post_idx").on(t.postId)],
);

/* ------------------------------------------------------------------ */
/* Appearance                                                          */
/* ------------------------------------------------------------------ */

export const menus = pgTable(
  "menus",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    location: text("location"), // header | footer | null
    ...timestamps,
  },
  (t) => [index("menus_site_idx").on(t.siteId)],
);

export const menuItems = pgTable(
  "menu_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    menuId: uuid("menu_id")
      .notNull()
      .references(() => menus.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    label: text("label").notNull(),
    url: text("url").notNull(),
    openInNewTab: boolean("open_in_new_tab").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("menu_items_menu_idx").on(t.menuId, t.sortOrder)],
);

export const widgets = pgTable(
  "widgets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    area: text("area").notNull().default("sidebar"), // sidebar | footer
    type: text("type").notNull(), // search | recent_posts | popular_posts | categories | social | html | tags
    title: text("title"),
    settings: jsonb("settings").$type<Record<string, unknown>>().default({}).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [index("widgets_site_area_idx").on(t.siteId, t.area, t.sortOrder)],
);

/** Theme catalogue. Code themes are registered at boot; uploaded themes are declarative (JSON manifests). */
export const themes = pgTable("themes", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  version: text("version").notNull().default("1.0.0"),
  description: text("description"),
  author: text("author"),
  baseTheme: text("base_theme"), // uploaded themes extend a code theme
  manifest: jsonb("manifest").$type<Record<string, unknown>>().default({}).notNull(),
  isSystem: boolean("is_system").notNull().default(false),
  ...timestamps,
});

export const themeSettings = pgTable(
  "theme_settings",
  {
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    themeKey: text("theme_key").notNull(),
    settings: jsonb("settings").$type<Record<string, unknown>>().default({}).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.themeKey] })],
);

export const siteSettings = pgTable(
  "site_settings",
  {
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    value: jsonb("value").$type<unknown>(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.key] })],
);

/* ------------------------------------------------------------------ */
/* SEO, analytics, audit                                               */
/* ------------------------------------------------------------------ */

export const redirects = pgTable(
  "redirects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    destination: text("destination").notNull(),
    statusCode: integer("status_code").notNull().default(301),
    hits: integer("hits").notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex("redirects_site_source_uq").on(t.siteId, t.source)],
);

/** Broken links found by the last scan (src/modules/links/service.ts). */
export const brokenLinks = pgTable(
  "broken_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(), // post | page
    entityId: uuid("entity_id").notNull(),
    /** Exactly as written in the content's HTML. */
    url: text("url").notNull(),
    reason: text("reason").notNull(),
    checkedAt: timestamp("checked_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("broken_links_site_idx").on(t.siteId)],
);

/** One row per site: when links were last scanned. */
export const linkScans = pgTable("link_scans", {
  siteId: uuid("site_id")
    .primaryKey()
    .references(() => sites.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  checked: integer("checked").notNull().default(0),
});

export const siteStatsDaily = pgTable(
  "site_stats_daily",
  {
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    views: integer("views").notNull().default(0),
    visitors: integer("visitors").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.day] })],
);

/** Views per path per day (analytics: top pages). */
export const pageViewsDaily = pgTable(
  "page_views_daily",
  {
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    path: text("path").notNull(),
    views: integer("views").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.day, t.path] })],
);

/** Views per day by dimension: referrer | campaign | device | browser | os | country. */
export const trafficDaily = pgTable(
  "traffic_daily",
  {
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    dimension: text("dimension").notNull(),
    value: text("value").notNull(),
    views: integer("views").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.day, t.dimension, t.value] })],
);

/** Reusable content blocks, inserted with [blok:key] or placed as a widget. */
export const reusableBlocks = pgTable(
  "reusable_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    key: text("key").notNull(),
    content: text("content").notNull().default(""),
    ...timestamps,
  },
  (t) => [uniqueIndex("reusable_blocks_site_key_uq").on(t.siteId, t.key)],
);

/* Newsletter: subscribers (double opt-in), campaigns and their deliveries. */

export const subscribers = pgTable(
  "subscribers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    /** pending (waiting for confirmation) | active | unsubscribed */
    status: text("status").notNull().default("pending"),
    /** Secret used in the confirm and unsubscribe links. */
    token: text("token").notNull(),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("subscribers_site_email_uq").on(t.siteId, t.email), uniqueIndex("subscribers_site_token_uq").on(t.siteId, t.token), index("subscribers_site_status_idx").on(t.siteId, t.status)],
);

export const newsletterCampaigns = pgTable(
  "newsletter_campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    content: text("content").notNull().default(""),
    /** Set when the campaign announces a post (sent once per post). */
    postId: uuid("post_id").references(() => posts.id, { onDelete: "set null" }),
    /** draft | sending | sent */
    status: text("status").notNull().default("draft"),
    total: integer("total").notNull().default(0),
    sent: integer("sent").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("newsletter_campaigns_site_idx").on(t.siteId, t.createdAt), index("newsletter_campaigns_post_idx").on(t.postId)],
);

export const newsletterDeliveries = pgTable(
  "newsletter_deliveries",
  {
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => newsletterCampaigns.id, { onDelete: "cascade" }),
    subscriberId: uuid("subscriber_id")
      .notNull()
      .references(() => subscribers.id, { onDelete: "cascade" }),
    /** pending | sent | failed */
    status: text("status").notNull().default("pending"),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.subscriberId] }), index("newsletter_deliveries_pending_idx").on(t.campaignId, t.status)],
);

/* Public API keys and outgoing webhooks. */

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** First characters of the key, shown in the admin to tell keys apart. */
    prefix: text("prefix").notNull(),
    keyHash: text("key_hash").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("api_keys_hash_uq").on(t.keyHash), index("api_keys_site_idx").on(t.siteId)],
);

export const webhooks = pgTable(
  "webhooks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    url: text("url").notNull(),
    secret: text("secret").notNull(),
    events: jsonb("events").$type<string[]>().default([]).notNull(),
    active: boolean("active").notNull().default(true),
    lastStatus: text("last_status"),
    lastAt: timestamp("last_at", { withTimezone: true }),
    failures: integer("failures").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("webhooks_site_idx").on(t.siteId)],
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id").references(() => sites.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    summary: text("summary"),
    meta: jsonb("meta").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).default(sql`now()`).notNull(),
  },
  (t) => [index("activity_site_created_idx").on(t.siteId, t.createdAt)],
);

/* ------------------------------------------------------------------ */
/* Contact form & notifications                                        */
/* ------------------------------------------------------------------ */

export const contactMessages = pgTable(
  "contact_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    subject: text("subject"),
    message: text("message").notNull(),
    status: text("status").notNull().default("new"), // new | read | archived | spam
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("contact_site_status_idx").on(t.siteId, t.status, t.createdAt)],
);

/** In-app notifications shown under the bell in the admin topbar. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    siteId: uuid("site_id").references(() => sites.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    url: text("url"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt, t.createdAt)],
);

/* ------------------------------------------------------------------ */
/* Relations                                                           */
/* ------------------------------------------------------------------ */

export const postsRelations = relations(posts, ({ one, many }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id] }),
  featuredImage: one(media, { fields: [posts.featuredImageId], references: [media.id] }),
  categories: many(postCategories),
  tags: many(postTags),
}));
export const postCategoriesRelations = relations(postCategories, ({ one }) => ({
  post: one(posts, { fields: [postCategories.postId], references: [posts.id] }),
  category: one(categories, { fields: [postCategories.categoryId], references: [categories.id] }),
}));
export const postTagsRelations = relations(postTags, ({ one }) => ({
  post: one(posts, { fields: [postTags.postId], references: [posts.id] }),
  tag: one(tags, { fields: [postTags.tagId], references: [tags.id] }),
}));
export const pagesRelations = relations(pages, ({ one }) => ({
  author: one(users, { fields: [pages.authorId], references: [users.id] }),
  featuredImage: one(media, { fields: [pages.featuredImageId], references: [media.id] }),
}));
export const categoriesRelations = relations(categories, ({ one }) => ({
  image: one(media, { fields: [categories.imageId], references: [media.id] }),
}));
export const commentsRelations = relations(comments, ({ one }) => ({
  post: one(posts, { fields: [comments.postId], references: [posts.id] }),
}));
export const menusRelations = relations(menus, ({ many }) => ({ items: many(menuItems) }));
export const menuItemsRelations = relations(menuItems, ({ one }) => ({
  menu: one(menus, { fields: [menuItems.menuId], references: [menus.id] }),
}));
export const activityRelations = relations(activityLogs, ({ one }) => ({
  user: one(users, { fields: [activityLogs.userId], references: [users.id] }),
}));
export const siteMembersRelations = relations(siteMembers, ({ one }) => ({
  user: one(users, { fields: [siteMembers.userId], references: [users.id] }),
  role: one(roles, { fields: [siteMembers.roleId], references: [roles.id] }),
  site: one(sites, { fields: [siteMembers.siteId], references: [sites.id] }),
}));
export const sitesRelations = relations(sites, ({ many }) => ({ domains: many(siteDomains) }));
export const siteDomainsRelations = relations(siteDomains, ({ one }) => ({
  site: one(sites, { fields: [siteDomains.siteId], references: [sites.id] }),
}));
