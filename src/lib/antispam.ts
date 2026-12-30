/**
 * Spam checks shared by comments and the contact form (Settings → Anti-spam):
 *
 * - Form token: a signed timestamp rendered with the form. Missing/forged → the
 *   request did not come from our page; too fresh → filled in by a bot.
 * - Cloudflare Turnstile (optional): verified server-side with the secret key.
 * - Link counting and the comment blocklist (blocklist lives in Settings → Komentar).
 */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Settings } from "@/lib/settings-schema";

const MAX_AGE_MS = 2 * 86400_000;

const sign = (payload: string) => createHmac("sha256", `cms-form:${process.env.AUTH_SECRET ?? "dev"}`).update(payload).digest("base64url");

/** Hidden-field value for a public form. */
export function issueFormToken(form: string) {
  const ts = Date.now().toString(36);
  return `${ts}.${sign(`${form}:${ts}`)}`;
}

export type TokenCheck = "ok" | "too_fast" | "expired" | "invalid";

export function checkFormToken(form: string, token: unknown, minSeconds: number): TokenCheck {
  if (typeof token !== "string") return "invalid";
  const [ts, sig] = token.split(".");
  if (!ts || !sig) return "invalid";
  const expected = Buffer.from(sign(`${form}:${ts}`));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return "invalid";
  const age = Date.now() - parseInt(ts, 36);
  if (!Number.isFinite(age) || age < 0 || age > MAX_AGE_MS) return "expired";
  if (age < minSeconds * 1000) return "too_fast";
  return "ok";
}

export const turnstileOn = (s: Settings["antispam"], where: "comments" | "contact") =>
  !!(s.turnstileSiteKey && s.turnstileSecretKey && (where === "comments" ? s.turnstileComments : s.turnstileContact));

/** Public props for a form: token + Turnstile site key (when on for that form). */
export function antispamProps(s: Settings["antispam"], form: "comments" | "contact") {
  return { token: issueFormToken(form), turnstileSiteKey: turnstileOn(s, form) ? s.turnstileSiteKey : "" };
}

export async function verifyTurnstile(secret: string, response: unknown, ip: string): Promise<boolean> {
  if (typeof response !== "string" || !response) return false;
  try {
    const body = new URLSearchParams({ secret, response });
    if (ip && ip !== "local") body.set("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(8000), cache: "no-store" });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (e) {
    console.error("[antispam] Turnstile tidak bisa dihubungi", e);
    return false;
  }
}

/** URLs, www.… and bare domains such as contoh.com / jasa-seo.co.id. */
const LINK_SRC = String.raw`(?:https?:\/\/|www\.)\S+|\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|biz|xyz|online|site|store|shop|top|club|io|co|id|me|link|click|live|app|dev|ru|cn)(?:\.[a-z]{2})?\b`;
export const countLinks = (text: string) => text.match(new RegExp(LINK_SRC, "gi"))?.length ?? 0;
export const hasLink = (text: string) => new RegExp(LINK_SRC, "i").test(text);

/** Comment blocklist (one word / IP / email per line), shared by both forms. */
export function blocked(blocklist: string, ...fields: string[]) {
  const words = blocklist.split("\n").map((w) => w.trim().toLowerCase()).filter(Boolean);
  const hay = fields.join(" ").toLowerCase();
  return words.some((w) => hay.includes(w));
}

export const tokenError: Record<Exclude<TokenCheck, "ok" | "too_fast">, string> = {
  expired: "Formulir sudah terlalu lama terbuka. Muat ulang halaman lalu kirim lagi.",
  invalid: "Formulir tidak valid. Muat ulang halaman lalu kirim lagi.",
};
