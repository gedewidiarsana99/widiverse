/**
 * Outgoing webhooks. `dispatchWebhook` POSTs a JSON event to every active
 * webhook of the site that subscribed to it. Requests are signed with
 * HMAC-SHA256 (header X-CMS-Signature: sha256=<hex> over the raw body) and
 * never go to private, loopback or link-local addresses. Call it inside
 * `after()`; it never throws.
 */
import "server-only";
import { createHmac } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { webhooks } from "@/db/schema";

export const WEBHOOK_EVENTS = {
  "post.published": "Artikel terbit",
  "post.updated": "Artikel terbit diperbarui",
  "post.deleted": "Artikel dihapus / ke sampah",
  "page.published": "Halaman terbit",
  "page.updated": "Halaman terbit diperbarui",
  "page.deleted": "Halaman dihapus",
  "entry.published": "Entri konten kustom terbit",
  "entry.updated": "Entri terbit diperbarui",
  "entry.deleted": "Entri dihapus",
  "comment.created": "Komentar baru",
  "contact.received": "Pesan kontak baru",
} as const;
export type WebhookEvent = keyof typeof WEBHOOK_EVENTS;

/** Disable a webhook after this many failures in a row. */
const MAX_FAILURES = 20;

function privateAddress(ip: string) {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return privateAddress(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

/** Throws when the URL is not http(s) or points at a private network address. */
export async function assertPublicUrl(raw: string) {
  const u = new URL(raw);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("URL harus diawali https:// atau http://");
  if (u.username || u.password) throw new Error("URL tidak boleh berisi nama pengguna atau kata sandi");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Alamat lokal tidak diizinkan");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => privateAddress(a.address))) throw new Error("Alamat jaringan internal tidak diizinkan");
  return u;
}

export function signPayload(secret: string, body: string) {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

export async function deliver(hook: { id: string; url: string; secret: string }, event: string, data: unknown) {
  const body = JSON.stringify({ event, createdAt: new Date().toISOString(), data });
  let status: string;
  let ok = false;
  try {
    await assertPublicUrl(hook.url);
    const res = await fetch(hook.url, {
      method: "POST",
      redirect: "manual", // a redirect could point inside the network
      signal: AbortSignal.timeout(10_000),
      headers: { "Content-Type": "application/json", "User-Agent": "ModernCMS-Webhook/1", "X-CMS-Event": event, "X-CMS-Signature": signPayload(hook.secret, body) },
      body,
    });
    ok = res.status >= 200 && res.status < 300;
    status = `HTTP ${res.status}`;
  } catch (e) {
    status = e instanceof Error ? e.message.slice(0, 200) : "Gagal";
  }
  await db
    .update(webhooks)
    .set({
      lastStatus: status, lastAt: new Date(),
      failures: ok ? 0 : sql`${webhooks.failures} + 1`,
      active: ok ? true : sql`${webhooks.failures} + 1 < ${MAX_FAILURES}`,
    })
    .where(eq(webhooks.id, hook.id));
  return { ok, status };
}

export async function dispatchWebhook(siteId: string, event: WebhookEvent, data: Record<string, unknown>) {
  try {
    const hooks = await db.select().from(webhooks).where(and(eq(webhooks.siteId, siteId), eq(webhooks.active, true)));
    await Promise.all(hooks.filter((h) => h.events.includes(event)).map((h) => deliver(h, event, data)));
  } catch (e) {
    console.error("[webhook]", e);
  }
}
