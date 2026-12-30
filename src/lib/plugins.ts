/**
 * Built-in plugins. They ship with the CMS and are switched on or off per
 * site in Admin → Plugin (settings group `plugins`). Content plugins rewrite
 * the article HTML at render time (`applyContentPlugins`); browser plugins are
 * small client components mounted by the site layout.
 */
import type { Settings } from "@/lib/settings-schema";
import { slugify } from "@/lib/utils";

export type PluginKey = "toc" | "readAlso" | "share" | "externalLinks" | "readingProgress" | "copyCode" | "backToTop" | "imageLightbox";

export const PLUGINS: { key: PluginKey; name: string; description: string; icon: string }[] = [
  { key: "toc", name: "Daftar isi", description: "Menampilkan daftar isi otomatis dari subjudul (H2/H3) di awal artikel panjang.", icon: "ListTree" },
  { key: "readAlso", name: "Baca juga", description: "Daftar tautan di akhir artikel ke artikel lain dari kategori yang sama.", icon: "BookOpen" },
  { key: "share", name: "Tombol bagikan", description: "Tombol WhatsApp, Facebook, X, Telegram, LinkedIn, email, dan salin tautan di akhir artikel.", icon: "Share2" },
  { key: "externalLinks", name: "Tautan luar di tab baru", description: "Tautan ke situs lain dibuka di tab baru, dengan rel=\"noopener\" demi keamanan.", icon: "ExternalLink" },
  { key: "readingProgress", name: "Bilah progres baca", description: "Garis tipis di atas layar yang memanjang mengikuti posisi baca artikel.", icon: "Gauge" },
  { key: "copyCode", name: "Salin kode", description: "Tombol “Salin” di setiap blok kode, berguna untuk blog teknologi.", icon: "Copy" },
  { key: "backToTop", name: "Tombol ke atas", description: "Tombol mengambang untuk kembali ke atas halaman.", icon: "ArrowUp" },
  { key: "imageLightbox", name: "Zoom gambar", description: "Gambar di artikel bisa diklik untuk dilihat lebih besar.", icon: "ZoomIn" },
];

export const SHARE_NETWORKS = {
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  x: "X",
  telegram: "Telegram",
  linkedin: "LinkedIn",
  email: "Email",
  copy: "Salin tautan",
} as const;

type P = Settings["plugins"];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const decode = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

/** Adds ids to h2/h3 and inserts a table of contents before the first one. */
export function insertToc(html: string, title: string, minHeadings: number) {
  const items: { id: string; text: string; level: number }[] = [];
  const used = new Set<string>();
  const out = html.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi, (m, lvl: string, attrs: string, inner: string) => {
    const text = decode(inner);
    if (!text) return m;
    const existing = attrs.match(/\sid=["']([^"']+)["']/)?.[1];
    let id = existing ?? (slugify(text) || "bagian");
    if (!existing) {
      let n = 2;
      const base = id;
      while (used.has(id)) id = `${base}-${n++}`;
    }
    used.add(id);
    items.push({ id, text, level: Number(lvl) });
    return existing ? m : `<h${lvl}${attrs} id="${id}">${inner}</h${lvl}>`;
  });
  if (items.length < minHeadings) return out;
  const groups: { it: (typeof items)[number]; children: typeof items }[] = [];
  for (const it of items) {
    if (it.level === 3 && groups.length) groups[groups.length - 1].children.push(it);
    else groups.push({ it, children: [] });
  }
  const link = (x: (typeof items)[number]) => `<a href="#${esc(x.id)}">${esc(x.text)}</a>`;
  const list = groups.map((g) => `<li>${link(g.it)}${g.children.length ? `<ol>${g.children.map((c) => `<li>${link(c)}</li>`).join("")}</ol>` : ""}</li>`).join("");
  const nav = `<nav class="cms-toc" aria-label="${esc(title)}"><details open><summary>${esc(title)}</summary><ol>${list}</ol></details></nav>`;
  const at = out.search(/<h[23][\s>]/i);
  return at < 0 ? nav + out : out.slice(0, at) + nav + out.slice(at);
}

/** Opens links to other hosts in a new tab with rel="noopener noreferrer". */
export function externalLinksNewTab(html: string, siteUrl: string) {
  let host = "";
  try { host = new URL(siteUrl).host; } catch { /* keep empty */ }
  return html.replace(/<a\s([^>]*?)>/gi, (m, attrs: string) => {
    const href = attrs.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href || !/^https?:\/\//i.test(href)) return m;
    try { if (new URL(href).host === host) return m; } catch { return m; }
    let a = attrs.replace(/\starget=["'][^"']*["']/i, "");
    const rel = a.match(/\srel=["']([^"']*)["']/i)?.[1] ?? "";
    const rels = new Set([...rel.split(/\s+/).filter(Boolean), "noopener", "noreferrer"]);
    a = a.replace(/\srel=["'][^"']*["']/i, "");
    return `<a ${a.trim()} target="_blank" rel="${[...rels].join(" ")}">`;
  });
}

export function shareHtml(p: P, url: string, title: string) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const links: Record<string, string> = {
    whatsapp: `https://wa.me/?text=${t}%20${u}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    x: `https://x.com/intent/post?url=${u}&text=${t}`,
    telegram: `https://t.me/share/url?url=${u}&text=${t}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
    email: `mailto:?subject=${t}&body=${u}`,
  };
  const items = p.shareNetworks.map((n) =>
    n === "copy"
      ? `<button type="button" class="cms-share__btn cms-share__btn--copy" data-cms-copy="${esc(url)}">${SHARE_NETWORKS.copy}</button>`
      : `<a class="cms-share__btn cms-share__btn--${n}" href="${esc(links[n])}" target="_blank" rel="noopener noreferrer nofollow">${SHARE_NETWORKS[n]}</a>`,
  );
  return items.length ? `<aside class="cms-share" aria-label="${esc(p.shareLabel)}"><p class="cms-share__label">${esc(p.shareLabel)}</p><div class="cms-share__list">${items.join("")}</div></aside>` : "";
}

/** "Baca juga": plain links to other posts. Empty list → nothing. */
export function readAlsoHtml(title: string, items: { title: string; url: string }[]) {
  if (!items.length) return "";
  return `<aside class="cms-readalso" aria-label="${esc(title)}"><p class="cms-readalso__label">${esc(title)}</p><ul>${items.map((i) => `<li><a href="${esc(i.url)}">${esc(i.title)}</a></li>`).join("")}</ul></aside>`;
}

/** Box at the start of an article that belongs to a series. */
export function seriesHtml(s: { name: string; items: { id: string; title: string; url: string }[] } | null, currentId: string) {
  if (!s || s.items.length < 2) return "";
  const at = s.items.findIndex((i) => i.id === currentId);
  if (at < 0) return "";
  const list = s.items.map((i) => (i.id === currentId ? `<li aria-current="page"><strong>${esc(i.title)}</strong></li>` : `<li><a href="${esc(i.url)}">${esc(i.title)}</a></li>`)).join("");
  return `<nav class="cms-series" aria-label="Seri artikel"><details><summary><span>Seri: ${esc(s.name)}</span> <small>Bagian ${at + 1} dari ${s.items.length}</small></summary><ol>${list}</ol></details></nav>`;
}

/** Questions and answers from accordions marked as FAQ (<details class="faq">). */
export function extractFaq(html: string) {
  return [...html.matchAll(/<details[^>]*\bclass="[^"]*\bfaq\b[^"]*"[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi)]
    .map((m) => ({ question: decode(m[1]), answer: decode(m[2].replace(/<\/(p|li|h[1-6]|div)>/gi, "$& ")).replace(/\s+/g, " ") }))
    .filter((f) => f.question && f.answer);
}

/** Applies the enabled content plugins to rendered HTML. */
export function applyContentPlugins(html: string, p: P, opts: { kind: "post" | "page" | "entry"; url: string; title: string; siteUrl: string; themeHasToc?: boolean; readAlso?: { title: string; url: string }[] }) {
  let out = html;
  if (p.toc && !opts.themeHasToc && (opts.kind !== "page" || p.tocOnPages)) out = insertToc(out, p.tocTitle, p.tocMinHeadings);
  if (p.externalLinks) out = externalLinksNewTab(out, opts.siteUrl);
  if (p.readAlso && opts.readAlso) out += readAlsoHtml(p.readAlsoTitle, opts.readAlso);
  if (p.share && opts.kind !== "page") out += shareHtml(p, opts.url, opts.title);
  return out;
}
