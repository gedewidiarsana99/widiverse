/**
 * Seeds roles/permissions, themes, a default website, an admin account and demo
 * content. Idempotent for catalogue data; demo content only on an empty site.
 * Run: `npm run db:seed`
 */
import "./load-env";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "./index";
import * as s from "./schema";
import { PERMISSIONS, ROLES, type RoleKey } from "../lib/permissions";
import { THEME_MANIFESTS } from "../themes/manifests";
import { defaultSettings } from "../lib/settings-schema";

async function seedRbac() {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await db.insert(s.permissions).values({ key, description }).onConflictDoNothing();
  }
  const perms = await db.select().from(s.permissions);
  const permId = new Map(perms.map((p) => [p.key, p.id]));
  for (const [key, r] of Object.entries(ROLES)) {
    await db
      .insert(s.roles)
      .values({ key, name: r.name, level: r.level, description: r.description })
      .onConflictDoUpdate({ target: s.roles.key, set: { name: r.name, level: r.level, description: r.description } });
    const [role] = await db.select().from(s.roles).where(eq(s.roles.key, key));
    for (const p of r.permissions) {
      await db.insert(s.rolePermissions).values({ roleId: role.id, permissionId: permId.get(p)! }).onConflictDoNothing();
    }
  }
}

async function seedThemes() {
  for (const m of THEME_MANIFESTS) {
    await db
      .insert(s.themes)
      .values({ key: m.key, name: m.name, version: m.version, description: m.description, author: m.author, isSystem: true, manifest: m as unknown as Record<string, unknown> })
      .onConflictDoUpdate({ target: s.themes.key, set: { name: m.name, version: m.version, description: m.description } });
  }
}

const html = (...paras: string[]) => paras.map((p) => (p.startsWith("<") ? p : `<p>${p}</p>`)).join("\n");

async function seedSite() {
  const existing = await db.select().from(s.sites).where(eq(s.sites.isDefault, true));
  if (existing.length) return existing[0];

  const [site] = await db
    .insert(s.sites)
    .values({ name: "Modern CMS", slug: "main", description: "Situs utama", isDefault: true, themeKey: "default" })
    .returning();
  const domains = ["localhost", "127.0.0.1"];
  try {
    const appHost = new URL(process.env.APP_URL ?? "").hostname.toLowerCase();
    if (appHost && !domains.includes(appHost)) domains.unshift(appHost);
  } catch {}
  await db.insert(s.siteDomains).values(domains.map((domain, i) => ({ siteId: site.id, domain, isPrimary: i === 0 })));

  const settings = defaultSettings();
  settings.general.siteName = "Modern CMS";
  settings.general.tagline = "CMS modern, cepat, dan ramah SEO";
  settings.general.siteUrl = process.env.APP_URL ?? "http://localhost:3000";
  settings.social.github = "https://github.com";
  for (const [key, value] of Object.entries(settings)) {
    await db.insert(s.siteSettings).values({ siteId: site.id, key, value });
  }
  return site;
}

async function seedAdmin(siteId: string) {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@example.com").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";
  let [user] = await db.select().from(s.users).where(eq(s.users.email, email));
  if (!user) {
    const isLocal = /localhost|127\.0\.0\.1/.test(process.env.APP_URL ?? "localhost");
    if (!isLocal && (password === "ChangeMe123!" || password.length < 10)) {
      throw new Error("SEED_ADMIN_PASSWORD masih bawaan atau kurang dari 10 karakter. Ganti dulu sebelum membuat admin di server produksi.");
    }
    [user] = await db
      .insert(s.users)
      .values({ email, username: "admin", name: "Administrator", passwordHash: await bcrypt.hash(password, 12), isSuperAdmin: true, bio: "Pengelola situs ini." })
      .returning();
    console.log(`✔ admin created: ${email}`);
  }
  const [role] = await db.select().from(s.roles).where(eq(s.roles.key, "super_admin" satisfies RoleKey));
  await db.insert(s.siteMembers).values({ siteId, userId: user.id, roleId: role.id }).onConflictDoNothing();
  return user;
}

async function seedContent(siteId: string, authorId: string) {
  if (process.env.SEED_DEMO_CONTENT === "false") return;
  const [any] = await db.select({ id: s.posts.id }).from(s.posts).where(eq(s.posts.siteId, siteId)).limit(1);
  if (any) return;

  const cats = await db
    .insert(s.categories)
    .values([
      { siteId, name: "Teknologi", slug: "teknologi", description: "Berita dan tutorial seputar teknologi." },
      { siteId, name: "Bisnis", slug: "bisnis", description: "Strategi dan wawasan bisnis digital." },
      { siteId, name: "Gaya Hidup", slug: "gaya-hidup", description: "Tips produktivitas dan keseharian." },
    ])
    .returning();
  const [webdev] = await db.insert(s.categories).values({ siteId, name: "Web Development", slug: "web-development", parentId: cats[0].id }).returning();
  const tagRows = await db
    .insert(s.tags)
    .values(["nextjs", "seo", "produktivitas", "startup", "desain"].map((t) => ({ siteId, name: t, slug: t })))
    .returning();

  const now = Date.now();
  const samples = [
    { title: "Selamat Datang di Modern CMS", cat: cats[0], tags: [0, 1], featured: true },
    { title: "Membangun Website Cepat dengan Next.js", cat: webdev, tags: [0] },
    { title: "Panduan SEO On-Page untuk Pemula", cat: cats[0], tags: [1] },
    { title: "7 Kebiasaan Penulis Produktif", cat: cats[2], tags: [2] },
    { title: "Strategi Konten untuk Startup Tahap Awal", cat: cats[1], tags: [3, 1] },
    { title: "Prinsip Desain Antarmuka yang Elegan", cat: cats[0], tags: [4] },
  ];
  for (const [i, p] of samples.entries()) {
    const slug = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const [post] = await db
      .insert(s.posts)
      .values({
        siteId,
        authorId,
        title: p.title,
        slug,
        excerpt: `Ringkasan singkat untuk artikel “${p.title}”.`,
        content: html(
          `Ini adalah contoh konten untuk <strong>${p.title}</strong>. Anda dapat mengedit atau menghapus artikel ini dari dashboard admin.`,
          "<h2>Mengapa ini penting</h2>",
          "Konten yang terstruktur dengan baik membantu pembaca dan mesin pencari memahami tulisan Anda.",
          "<ul><li>Gunakan heading yang jelas</li><li>Tulis paragraf yang ringkas</li><li>Tambahkan gambar dengan alt text</li></ul>",
          "<blockquote><p>Tulisan yang baik adalah tulisan yang mudah dipahami.</p></blockquote>",
        ),
        status: "published",
        publishedAt: new Date(now - i * 86400000 * 3),
        isFeatured: !!p.featured,
        viewCount: Math.floor(Math.random() * 500),
      })
      .returning();
    await db.insert(s.postCategories).values({ postId: post.id, categoryId: p.cat.id });
    for (const t of p.tags) await db.insert(s.postTags).values({ postId: post.id, tagId: tagRows[t].id });
    if (i === 0) {
      await db.insert(s.comments).values([
        { siteId, postId: post.id, authorName: "Budi", authorEmail: "budi@example.com", content: "Artikel yang sangat membantu!", status: "approved" },
        { siteId, postId: post.id, authorName: "Sari", authorEmail: "sari@example.com", content: "Menunggu artikel berikutnya.", status: "pending" },
      ]);
    }
  }
  await db.insert(s.posts).values({ siteId, authorId, title: "Draf: Rencana Konten Tahun Depan", slug: "draf-rencana-konten", status: "draft", content: "<p>Draf…</p>" });

  const pageRows = await db
    .insert(s.pages)
    .values([
      { siteId, authorId, title: "Tentang Kami", slug: "about", status: "published", publishedAt: new Date(), content: html("Kami adalah tim yang membangun CMS modern untuk semua orang.") },
      { siteId, authorId, title: "Kontak", slug: "contact", template: "contact", status: "published", publishedAt: new Date(), content: html("Hubungi kami melalui email: halo@example.com") },
      { siteId, authorId, title: "Kebijakan Privasi", slug: "privacy-policy", status: "published", publishedAt: new Date(), content: html("Kami menghormati privasi Anda. Halaman ini menjelaskan data apa yang kami kumpulkan.") },
    ])
    .returning();

  const [header] = await db.insert(s.menus).values({ siteId, name: "Menu Utama", location: "header" }).returning();
  await db.insert(s.menuItems).values([
    { menuId: header.id, label: "Beranda", url: "/", sortOrder: 0 },
    { menuId: header.id, label: "Teknologi", url: "/category/teknologi", sortOrder: 1 },
    { menuId: header.id, label: "Bisnis", url: "/category/bisnis", sortOrder: 2 },
    { menuId: header.id, label: "Tentang", url: "/about", sortOrder: 3 },
    { menuId: header.id, label: "Kontak", url: "/contact", sortOrder: 4 },
  ]);
  const [footer] = await db.insert(s.menus).values({ siteId, name: "Menu Footer", location: "footer" }).returning();
  await db.insert(s.menuItems).values(
    pageRows.map((p, i) => ({ menuId: footer.id, label: p.title, url: `/${p.slug}`, sortOrder: i })),
  );

  await db.insert(s.widgets).values([
    { siteId, area: "sidebar", type: "search", title: "Cari", sortOrder: 0 },
    { siteId, area: "sidebar", type: "popular_posts", title: "Terpopuler", settings: { count: 5 }, sortOrder: 1 },
    { siteId, area: "sidebar", type: "categories", title: "Kategori", sortOrder: 2 },
    { siteId, area: "sidebar", type: "tags", title: "Tag", sortOrder: 3 },
    { siteId, area: "footer", type: "recent_posts", title: "Terbaru", settings: { count: 4 }, sortOrder: 0 },
    { siteId, area: "footer", type: "social", title: "Ikuti Kami", sortOrder: 1 },
  ]);

  const days = 14;
  for (let d = days - 1; d >= 0; d--) {
    const day = new Date(now - d * 86400000).toISOString().slice(0, 10);
    const views = 80 + Math.floor(Math.random() * 120);
    await db.insert(s.siteStatsDaily).values({ siteId, day, views, visitors: Math.floor(views * 0.6) }).onConflictDoNothing();
  }
  await db.insert(s.activityLogs).values({ siteId, userId: authorId, action: "site.seeded", summary: "Konten demo dibuat" });
  console.log("✔ demo content created");
}

async function main() {
  await seedRbac();
  await seedThemes();
  const site = await seedSite();
  const admin = await seedAdmin(site.id);
  await seedContent(site.id, admin.id);
  console.log("✔ seed complete");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
