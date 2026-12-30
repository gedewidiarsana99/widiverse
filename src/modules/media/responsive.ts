/**
 * Images inside article/page HTML are stored with only their full-size URL.
 * When the page is rendered, those that come from the media library get the
 * smaller variants (srcset), their dimensions (no layout shift) and lazy loading.
 */
import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { media } from "@/db/schema";
import { publicCache } from "@/lib/public-cache";
import { srcSet } from "./service";

const IMG = /<img\b[^>]*>/gi;
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, "i"))?.[1];
const SIZES = "(max-width: 768px) 100vw, 768px";

const mediaByUrl = publicCache("content-images", (siteId: string, urls: string[]) =>
  db.select({ url: media.url, width: media.width, height: media.height, variants: media.variants }).from(media).where(and(eq(media.siteId, siteId), inArray(media.url, urls))),
);

/** `firstEager`: the first image is probably the first thing visitors see, so it is not lazy-loaded. */
export async function responsiveImages(siteId: string, html: string, baseUrl: string, opts: { firstEager?: boolean } = {}): Promise<string> {
  const tags = html.match(IMG);
  if (!tags) return html;
  const local = (src: string) => (src.startsWith(baseUrl + "/") ? src.slice(baseUrl.length) : src);
  const urls = [...new Set(tags.map((t) => attr(t, "src")).filter((s): s is string => !!s).flatMap((s) => [s, local(s)]))].sort();
  const rows = urls.length ? await mediaByUrl(siteId, urls) : [];
  const known = new Map(rows.map((r) => [r.url, r]));

  let n = 0;
  return html.replace(IMG, (tag) => {
    const eager = n++ === 0 && opts.firstEager;
    const src = attr(tag, "src");
    const m = src ? (known.get(src) ?? known.get(local(src))) : undefined;
    const add: string[] = [];
    if (m?.variants.length && !attr(tag, "srcset")) {
      const width = Number(attr(tag, "width")) || 0;
      add.push(`srcset="${srcSet(m)}"`, `sizes="${width && width < 768 ? `(max-width: ${width}px) 100vw, ${width}px` : SIZES}"`);
    }
    if (m?.width && m.height && !attr(tag, "width") && !attr(tag, "height")) add.push(`width="${m.width}"`, `height="${m.height}"`);
    let out = tag;
    if (eager) out = out.replace(/\sloading\s*=\s*"[^"]*"/i, "");
    else if (!attr(out, "loading")) add.push('loading="lazy"');
    if (!attr(out, "decoding")) add.push('decoding="async"');
    return add.length ? out.replace(/^<img\b/i, () => `<img ${add.join(" ")}`) : out;
  });
}
