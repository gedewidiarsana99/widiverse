/**
 * RBAC catalogue. The database (`roles`, `permissions`, `role_permissions`)
 * is seeded from these definitions; checks at runtime read from the database,
 * so administrators can later edit role grants without code changes.
 */
export const PERMISSIONS = {
  "dashboard.view": "Access the admin dashboard",
  "analytics.view": "View visitor statistics",
  "posts.create": "Create posts",
  "posts.edit_own": "Edit own posts",
  "posts.edit_any": "Edit any post",
  "posts.publish": "Publish / schedule posts",
  "posts.delete_own": "Delete own posts",
  "posts.delete_any": "Delete any post",
  "pages.manage": "Create, edit and delete pages",
  "entries.manage": "Create, edit and delete custom content entries",
  "blocks.manage": "Create, edit and delete reusable blocks",
  "newsletter.manage": "Manage newsletter subscribers and send campaigns",
  "types.manage": "Define custom content types and fields",
  "media.upload": "Upload media",
  "media.manage_any": "Edit/delete any media",
  "taxonomy.manage": "Manage categories and tags",
  "comments.moderate": "Moderate comments",
  "messages.manage": "Read contact form messages",
  "appearance.manage": "Manage menus and widgets",
  "themes.manage": "Activate and configure themes",
  "code.inject": "Insert custom HTML / JavaScript",
  "seo.manage": "Manage redirects and SEO settings",
  "settings.manage": "Manage website settings",
  "users.manage": "Manage users and roles",
  "sites.manage": "Manage websites (multi-site)",
  "api.manage": "Manage API keys and webhooks",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export type RoleKey = "super_admin" | "administrator" | "editor" | "author" | "contributor" | "subscriber";

const ALL = Object.keys(PERMISSIONS) as Permission[];

export const ROLES: Record<RoleKey, { name: string; level: number; description: string; permissions: Permission[] }> = {
  super_admin: {
    name: "Super Admin",
    level: 100,
    description: "Akses penuh ke semua website di platform",
    permissions: ALL,
  },
  administrator: {
    name: "Administrator",
    level: 80,
    description: "Akses penuh ke satu website",
    permissions: ALL.filter((p) => p !== "sites.manage"),
  },
  editor: {
    name: "Editor",
    level: 60,
    description: "Menerbitkan dan mengelola semua konten",
    permissions: [
      "dashboard.view",
      "posts.create",
      "posts.edit_own",
      "posts.edit_any",
      "posts.publish",
      "posts.delete_own",
      "posts.delete_any",
      "pages.manage",
      "entries.manage",
      "blocks.manage",
      "media.upload",
      "media.manage_any",
      "taxonomy.manage",
      "comments.moderate",
      "messages.manage",
      "analytics.view",
    ],
  },
  author: {
    name: "Author",
    level: 40,
    description: "Menulis dan menerbitkan artikel sendiri",
    permissions: ["dashboard.view", "posts.create", "posts.edit_own", "posts.publish", "posts.delete_own", "media.upload"],
  },
  contributor: {
    name: "Contributor",
    level: 20,
    description: "Menulis artikel untuk direview, tidak bisa menerbitkan",
    permissions: ["dashboard.view", "posts.create", "posts.edit_own", "posts.delete_own"],
  },
  subscriber: {
    name: "Subscriber",
    level: 0,
    description: "Hanya dapat mengelola profil sendiri",
    permissions: ["dashboard.view"],
  },
};
