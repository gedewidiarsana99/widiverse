/**
 * Google AdSense helpers shared by the server renderer and theme templates.
 *
 * Placement rules follow the AdSense program & ad placement policies:
 * - ads only on pages with real publisher content (posts, pages, listings);
 *   never on search results, 404/error pages, previews or admin screens;
 * - ads are clearly separated from content and may only be labelled
 *   "Advertisements" / "Sponsored Links" (or a translation);
 * - no ads in floating/sticky boxes, none placed to look like navigation;
 * - content must outweigh ads: in-article units need a minimum length and are
 *   spaced several paragraphs apart, never right before the end of the text.
 */

export type AdPlacement = "beforeContent" | "inArticle" | "afterContent" | "listing" | "sidebar";

export type AdsRuntime = {
  client: string;
  autoAds: boolean;
  slots: Partial<Record<AdPlacement, string>>;
  label: string | null;
  test: boolean;
  nonPersonalized: boolean;
  /** Development: draw outlined placeholders instead of requesting ads. */
  placeholder: boolean;
  inArticleEvery: number;
  inArticleMax: number;
  minWords: number;
  showOnPages: boolean;
};

export const PLACEMENT_LABELS: Record<AdPlacement, string> = {
  beforeContent: "Sebelum konten",
  inArticle: "Di dalam artikel",
  afterContent: "Setelah konten",
  listing: "Daftar artikel",
  sidebar: "Sidebar",
};

export const ADSENSE_SRC = (client: string) => `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** HTML for one responsive unit, used where content is an HTML string. */
export function adUnitHtml(ads: AdsRuntime, placement: AdPlacement): string {
  const slot = ads.slots[placement];
  if (!slot) return "";
  const label = ads.label ? `<span class="cms-ad-label">${esc(ads.label)}</span>` : "";
  if (ads.placeholder) {
    return `<aside class="cms-ad cms-ad-placeholder not-prose" data-placement="${placement}" aria-label="Iklan">${label}<div class="cms-ad-ph">Slot iklan AdSense · ${esc(PLACEMENT_LABELS[placement])} · responsif</div></aside>`;
  }
  const fmt =
    placement === "inArticle"
      ? `data-ad-layout="in-article" data-ad-format="fluid" style="display:block;text-align:center"`
      : `data-ad-format="auto" data-full-width-responsive="true" style="display:block"`;
  return `<aside class="cms-ad not-prose" data-placement="${placement}" aria-label="Iklan">${label}<ins class="adsbygoogle" ${fmt} data-ad-client="${esc(ads.client)}" data-ad-slot="${esc(slot)}"${ads.test ? ' data-adtest="on"' : ""}></ins></aside>`;
}

const wordCount = (html: string) => html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

/**
 * Put ads into article HTML: one before, a few between top-level paragraphs,
 * one after. Paragraphs inside lists, quotes, tables etc. are never split.
 */
export function injectContentAds(html: string, ads: AdsRuntime): string {
  const before = adUnitHtml(ads, "beforeContent");
  const after = adUnitHtml(ads, "afterContent");
  const unit = adUnitHtml(ads, "inArticle");
  let body = html;
  if (unit && ads.inArticleMax > 0 && wordCount(html) >= ads.minWords) {
    // offsets right after each top-level </p>
    const ends: number[] = [];
    const re = /<(\/?)([a-z][a-z0-9]*)\b[^>]*>/gi;
    const containers = new Set(["blockquote", "ul", "ol", "table", "figure", "div", "pre", "details", "aside", "section"]);
    let depth = 0;
    for (let m; (m = re.exec(html)); ) {
      const tag = m[2].toLowerCase();
      if (containers.has(tag)) depth = Math.max(0, depth + (m[1] ? -1 : 1));
      else if (tag === "p" && m[1] && depth === 0) ends.push(m.index + m[0].length);
    }
    const picks: number[] = [];
    // after paragraph N, 2N, …; keep at least 2 paragraphs after the last unit
    for (let i = ads.inArticleEvery; i <= ends.length - 2 && picks.length < ads.inArticleMax; i += ads.inArticleEvery) picks.push(ends[i - 1]);
    for (const at of picks.reverse()) body = body.slice(0, at) + unit + body.slice(at);
  }
  return before + body + after;
}
