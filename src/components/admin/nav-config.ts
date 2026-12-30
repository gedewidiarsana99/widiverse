import type { Permission } from "@/lib/permissions";

export type NavItem = { label: string; href: string; icon: string; permission?: Permission; children?: { label: string; href: string; permission?: Permission }[] };
/** `folded` groups hold rarely used pages and stay closed until opened. */
export type NavGroup = { label?: string; folded?: boolean; items: NavItem[] };

export const ADMIN_NAV: NavGroup[] = [
  { items: [
    { label: "Dashboard", href: "/admin", icon: "LayoutDashboard", permission: "dashboard.view" },
    { label: "Statistik", href: "/admin/analytics", icon: "BarChart3", permission: "analytics.view" },
  ] },
  {
    label: "Konten",
    items: [
      {
        label: "Artikel", href: "/admin/posts", icon: "FileText", permission: "posts.create",
        children: [
          { label: "Semua Artikel", href: "/admin/posts" },
          { label: "Tambah Baru", href: "/admin/posts/new" },
          { label: "Kategori", href: "/admin/categories", permission: "taxonomy.manage" },
          { label: "Tag", href: "/admin/tags", permission: "taxonomy.manage" },
        ],
      },
      { label: "Halaman", href: "/admin/pages", icon: "StickyNote", permission: "pages.manage" },
      { label: "Media", href: "/admin/media", icon: "Image", permission: "media.upload" },
      { label: "Komentar", href: "/admin/comments", icon: "MessageSquare", permission: "comments.moderate" },
      { label: "Pesan", href: "/admin/messages", icon: "Inbox", permission: "messages.manage" },
      { label: "Newsletter", href: "/admin/newsletter", icon: "Mail", permission: "newsletter.manage" },
      { label: "Blok", href: "/admin/blocks", icon: "Blocks", permission: "blocks.manage" },
      { label: "Konten Kustom", href: "/admin/entries", icon: "Layers", permission: "entries.manage" },
    ],
  },
  {
    label: "Tampilan",
    items: [
      { label: "Tema", href: "/admin/appearance/themes", icon: "Palette", permission: "themes.manage" },
      { label: "Kustomisasi", href: "/admin/appearance/customize", icon: "SlidersHorizontal", permission: "themes.manage" },
      { label: "Menu", href: "/admin/appearance/menus", icon: "Menu", permission: "appearance.manage" },
      { label: "Widget", href: "/admin/appearance/widgets", icon: "LayoutGrid", permission: "appearance.manage" },
    ],
  },
  {
    label: "Sistem",
    items: [
      { label: "Pengaturan", href: "/admin/settings", icon: "Settings", permission: "settings.manage" },
      { label: "SEO & Redirect", href: "/admin/seo", icon: "Search", permission: "seo.manage" },
      { label: "Pengguna", href: "/admin/users", icon: "Users", permission: "users.manage" },
      { label: "Backup & Restore", href: "/admin/backup", icon: "DatabaseBackup", permission: "settings.manage" },
    ],
  },
  {
    label: "Lanjutan",
    folded: true,
    items: [
      { label: "Plugin", href: "/admin/plugins", icon: "Puzzle", permission: "settings.manage" },
      { label: "Bahasa", href: "/admin/languages", icon: "Languages", permission: "settings.manage" },
      { label: "Jenis Konten", href: "/admin/content-types", icon: "Shapes", permission: "types.manage" },
      { label: "API & Webhook", href: "/admin/api", icon: "Webhook", permission: "api.manage" },
      { label: "Log Aktivitas", href: "/admin/activity", icon: "History", permission: "settings.manage" },
      { label: "Website", href: "/admin/sites", icon: "Globe", permission: "sites.manage" },
    ],
  },
];
