/**
 * XSS protection for rich-text HTML coming from the editor. Only a safe subset
 * of tags/attributes survives; iframes are limited to YouTube embeds.
 */
import sanitizeHtml from "sanitize-html";

const YT = /^(https?:)?\/\/(www\.)?(youtube\.com|youtube-nocookie\.com)\/embed\//;

export function sanitizeContent(dirty: string): string {
  return sanitizeHtml(dirty, {
    allowedTags: [
      "h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "strong", "b", "em", "i", "u", "s", "mark", "sub", "sup",
      "a", "ul", "ol", "li", "blockquote", "pre", "code", "span", "div", "figure", "figcaption", "img", "picture", "source",
      "table", "thead", "tbody", "tfoot", "tr", "th", "td", "colgroup", "col", "iframe", "details", "summary",
    ],
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "srcset", "sizes", "alt", "title", "width", "height", "loading", "decoding"],
      source: ["srcset", "type", "media"],
      iframe: ["src", "width", "height", "allow", "allowfullscreen", "frameborder", "title"],
      td: ["colspan", "rowspan", "colwidth"],
      th: ["colspan", "rowspan", "colwidth"],
      code: ["class"],
      pre: ["class"],
      div: ["data-youtube-video", "data-type", "class"],
      details: ["class", "open"],
      summary: ["class"],
      span: ["class"],
      p: ["style"],
      h1: ["style"], h2: ["style"], h3: ["style"], h4: ["style"], h5: ["style"], h6: ["style"],
    },
    allowedStyles: { "*": { "text-align": [/^(left|right|center|justify)$/] } },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    exclusiveFilter: (frame) => frame.tag === "iframe" && !YT.test(frame.attribs.src ?? ""),
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: attribs.target === "_blank" ? { ...attribs, rel: "noopener noreferrer" } : attribs,
      }),
    },
  });
}

/** Plain-text only (comments, names). */
export function sanitizePlain(dirty: string): string {
  return sanitizeHtml(dirty, { allowedTags: [], allowedAttributes: {} }).trim();
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/**
 * Tags removed, entities decoded: real plain text ("A & B", not "A &amp; B").
 * Only for values rendered as React text (comments, imported titles), which React
 * escapes itself; never insert the result into raw HTML.
 */
export function plainText(dirty: string): string {
  return sanitizeHtml(dirty, { allowedTags: [], allowedAttributes: {} })
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m),
    )
    .trim();
}
