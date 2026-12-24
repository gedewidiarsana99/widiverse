/**
 * Website settings: one Zod schema per settings group. Each group is stored as
 * a single row in `site_settings` (key = group name, value = JSON).
 */
import { z } from "zod";

const optionalUrl = z.union([z.literal(""), z.url()]).default("");
/** AdSense ad unit ID (`data-ad-slot`), digits only; empty = placement off. */
const adSlotId = z.string().trim().regex(/^(\d{6,20})?$/, "Hanya angka, mis. 1234567890").default("");

export const settingsSchemas = {
  general: z.object({
    siteName: z.string().min(1).max(120).default("My Website"),
    tagline: z.string().max(300).default(""),
    siteUrl: optionalUrl,
    logoUrl: z.string().max(500).default(""),
    // Optional logo shown in dark mode (e.g. white text). Empty = use logoUrl in both modes.
    logoDarkUrl: z.string().max(500).default(""),
    // Shown as the email button on pages that use the "Kontak" template.
    contactEmail: z.union([z.literal(""), z.email("Email tidak valid")]).default(""),
    faviconUrl: z.string().max(500).default(""),
    timezone: z.string().default("Asia/Jakarta"),
    language: z.string().default("id"),
    dateFormat: z.enum(["d MMMM yyyy", "dd/MM/yyyy", "MMMM d, yyyy", "yyyy-MM-dd"]).default("d MMMM yyyy"),
  }),
  reading: z.object({
    postsPerPage: z.coerce.number().int().min(1).max(100).default(10),
    homepageDisplay: z.enum(["latest", "page"]).default("latest"),
    homepagePageId: z.string().default(""),
    feedItems: z.coerce.number().int().min(1).max(100).default(20),
    discourageSearchEngines: z.coerce.boolean().default(false),
  }),
  writing: z.object({
    defaultCategoryId: z.string().default(""),
    autosaveSeconds: z.coerce.number().int().min(5).max(600).default(20),
    permalinkStructure: z.enum(["plain", "blog", "date"]).default("plain"),
  }),
  comments: z.object({
    enabled: z.coerce.boolean().default(true),
    requireApproval: z.coerce.boolean().default(true),
    requireNameEmail: z.coerce.boolean().default(true),
    closeAfterDays: z.coerce.number().int().min(0).max(3650).default(0),
    nested: z.coerce.boolean().default(true),
    blocklist: z.string().default(""),
    notifyAuthor: z.coerce.boolean().default(true),
    notifyEmail: z.union([z.literal(""), z.email("Email tidak valid")]).default(""),
  }),
  /** Shared by comments and the contact form (src/lib/antispam.ts). */
  antispam: z.object({
    // A human needs a few seconds to fill in a form; faster submissions are marked spam.
    minSeconds: z.coerce.number().int().min(0).max(60).default(3),
    // More links than this → spam (comments and contact messages). 0 = any link is spam.
    maxLinks: z.coerce.number().int().min(0).max(20).default(3),
    // Same text from the same email/IP within 24 hours is refused.
    blockDuplicates: z.coerce.boolean().default(true),
    // Commenters whose earlier comment was approved skip moderation (when it has no links).
    autoApproveKnown: z.coerce.boolean().default(false),
    // Cloudflare Turnstile (free, privacy-friendly CAPTCHA). Empty keys = off.
    turnstileSiteKey: z.string().trim().max(200).default(""),
    turnstileSecretKey: z.string().trim().max(200).default(""),
    turnstileComments: z.coerce.boolean().default(true),
    turnstileContact: z.coerce.boolean().default(true),
  }),
  contact: z.object({
    enabled: z.coerce.boolean().default(true),
    // Where new messages are emailed. Empty = the contact email in General, then none.
    notifyEmail: z.union([z.literal(""), z.email("Email tidak valid")]).default(""),
    heading: z.string().max(120).default("Kirim Pesan"),
    intro: z.string().max(500).default("Isi formulir di bawah ini, kami akan membalas lewat email."),
    successMessage: z.string().max(300).default("Terima kasih! Pesan Anda sudah kami terima."),
    askSubject: z.coerce.boolean().default(true),
  }),
  smtp: z.object({
    host: z.string().default(""),
    port: z.coerce.number().int().min(0).max(65535).default(587),
    secure: z.coerce.boolean().default(false),
    user: z.string().default(""),
    password: z.string().default(""),
    fromEmail: z.string().default(""),
    fromName: z.string().default(""),
  }),
  social: z.object({
    facebook: optionalUrl,
    twitter: optionalUrl,
    instagram: optionalUrl,
    youtube: optionalUrl,
    linkedin: optionalUrl,
    github: optionalUrl,
  }),
  analytics: z.object({
    googleAnalyticsId: z.string().regex(/^(G-[A-Z0-9]+)?$/i, "Format: G-XXXXXXX").default(""),
    googleTagManagerId: z.string().regex(/^(GTM-[A-Z0-9]+)?$/i, "Format: GTM-XXXXXX").default(""),
    googleSiteVerification: z.string().max(200).default(""),
    bingSiteVerification: z.string().max(200).default(""),
    // Accepts the bare code or the whole <meta name="ahrefs-site-verification" content="…"> tag.
    ahrefsSiteVerification: z.preprocess(
      (v) => (typeof v === "string" ? (/content\s*=\s*["']([^"']+)["']/i.exec(v)?.[1] ?? v).trim() : v),
      z.string().max(200).regex(/^[A-Za-z0-9_-]*$/, "Kode verifikasi hanya berisi huruf, angka, - atau _"),
    ).default(""),
  }),
  seo: z.object({
    titleTemplate: z.string().default("%s | {site}"),
    defaultMetaDescription: z.string().max(320).default(""),
    defaultOgImage: z.string().default(""),
    twitterHandle: z.string().default(""),
    robotsExtra: z.string().default(""),
    autoInternalLinks: z.coerce.boolean().default(false),
  }),
  ads: z.object({
    enabled: z.coerce.boolean().default(false),
    /** AdSense publisher ID. "pub-…" is accepted and normalised to "ca-pub-…". */
    publisherId: z
      .string()
      .trim()
      .transform((v) => (/^pub-\d+$/.test(v) ? `ca-${v}` : v))
      .pipe(z.string().regex(/^(ca-pub-\d{10,20})?$/, "Format: ca-pub-1234567890123456"))
      .default(""),
    autoAds: z.coerce.boolean().default(true),
    slotBeforeContent: adSlotId,
    slotInArticle: adSlotId,
    slotAfterContent: adSlotId,
    slotListing: adSlotId,
    slotSidebar: adSlotId,
    inArticleEvery: z.coerce.number().int().min(2).max(20).default(4),
    inArticleMax: z.coerce.number().int().min(0).max(5).default(2),
    minWords: z.coerce.number().int().min(0).max(5000).default(300),
    label: z.enum(["none", "Iklan", "Advertisement", "Sponsored Links", "Tautan Bersponsor"]).default("Iklan"),
    showOnPages: z.coerce.boolean().default(false),
    hideForLoggedIn: z.coerce.boolean().default(true),
    nonPersonalized: z.coerce.boolean().default(false),
    testMode: z.coerce.boolean().default(false),
    adsTxtExtra: z.string().max(5000).default(""),
  }),
  newsletter: z.object({
    enabled: z.coerce.boolean().default(false),
    /** Email subscribers when a post is published for the first time. */
    sendOnPublish: z.coerce.boolean().default(true),
    /** Show the subscribe form under every article. */
    formAfterPost: z.coerce.boolean().default(true),
    formTitle: z.string().trim().max(100).default("Berlangganan newsletter"),
    formText: z.string().trim().max(300).default("Dapatkan artikel terbaru langsung di email Anda. Gratis, bisa berhenti kapan saja."),
    /** Emails per batch and the pause between batches (keeps within hosting SMTP limits). */
    batchSize: z.coerce.number().int().min(1).max(200).default(20),
    batchDelaySeconds: z.coerce.number().int().min(0).max(600).default(15),
  }),
  /** Multilingual content: each post/page has a language and links to its translations. */
  languages: z.object({
    enabled: z.coerce.boolean().default(false),
    /** Extra languages besides general.language (BCP 47 codes, e.g. "en", "ja", "pt-BR"). */
    codes: z.array(z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, "Kode bahasa tidak valid")).max(20).default(["en"]),
    switcherLabel: z.string().trim().max(60).default("Baca dalam bahasa lain:"),
  }),
  /** Built-in plugins (src/lib/plugins.ts), switched on per site. */
  plugins: z.object({
    toc: z.coerce.boolean().default(false),
    tocMinHeadings: z.coerce.number().int().min(2).max(10).default(3),
    tocTitle: z.string().trim().max(60).default("Daftar isi"),
    tocOnPages: z.coerce.boolean().default(false),
    share: z.coerce.boolean().default(false),
    shareNetworks: z.array(z.enum(["whatsapp", "facebook", "x", "telegram", "linkedin", "email", "copy"])).default(["whatsapp", "facebook", "x", "telegram", "copy"]),
    shareLabel: z.string().trim().max(60).default("Bagikan artikel ini"),
    /** "Baca juga": links to other posts in the same category, at the end of the article. */
    readAlso: z.coerce.boolean().default(true),
    readAlsoTitle: z.string().trim().max(60).default("Baca juga"),
    readAlsoCount: z.coerce.number().int().min(1).max(10).default(3),
    externalLinks: z.coerce.boolean().default(false),
    readingProgress: z.coerce.boolean().default(false),
    copyCode: z.coerce.boolean().default(false),
    backToTop: z.coerce.boolean().default(true),
    imageLightbox: z.coerce.boolean().default(true),
  }),
  api: z.object({
    /** The read-only REST API at /api/v1. */
    enabled: z.coerce.boolean().default(false),
    /** Allow requests without an API key (published content only, like the website itself). */
    allowAnonymous: z.coerce.boolean().default(false),
    /** Origins allowed by CORS, one per line; "*" for any. Empty = no CORS headers. */
    corsOrigins: z.string().max(2000).default(""),
  }),
  /** Scheduled backups (src/modules/backup/auto.ts), run by cron. */
  backup: z.object({
    enabled: z.coerce.boolean().default(true),
    frequency: z.enum(["daily", "weekly"]).default("daily"),
    /** Hour of the day in the site's timezone. */
    hour: z.coerce.number().int().min(0).max(23).default(2),
    keep: z.coerce.number().int().min(1).max(60).default(7),
    includeMedia: z.coerce.boolean().default(true),
    /** Receives a data-only copy of every backup. Empty = no email. */
    emailTo: z.union([z.literal(""), z.email("Email tidak valid")]).default(""),
  }),
  code: z.object({
    head: z.string().max(20000).default(""),
    bodyEnd: z.string().max(20000).default(""),
  }),
} as const;

export type SettingsGroup = keyof typeof settingsSchemas;
export type Settings = { [K in SettingsGroup]: z.infer<(typeof settingsSchemas)[K]> };

export const SETTINGS_GROUPS = Object.keys(settingsSchemas) as SettingsGroup[];

export function defaultSettings(): Settings {
  const out = {} as Record<string, unknown>;
  for (const g of SETTINGS_GROUPS) out[g] = settingsSchemas[g].parse({});
  return out as Settings;
}
