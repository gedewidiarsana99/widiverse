"use server";
/** API keys and webhooks (api.manage). A key is shown once; only its SHA-256 hash is stored. */
import { createHash, randomBytes } from "node:crypto";
import { and, count, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { apiKeys, webhooks } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { assertPublicUrl, deliver, WEBHOOK_EVENTS } from "@/lib/webhooks";
import type { ActionResult } from "@/lib/utils";
import { revalidate } from "@/lib/public-cache";

function fail(e: unknown): ActionResult<never> {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Isian tidak valid" };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan pada server." };
}
const done = () => revalidate("/admin/api");

export async function createApiKeyAction(name: string): Promise<ActionResult<{ key: string }>> {
  try {
    const ctx = await assertPermission("api.manage");
    const label = z.string().trim().min(1, "Beri nama kunci").max(80).parse(name);
    const [{ n }] = await db.select({ n: count() }).from(apiKeys).where(and(eq(apiKeys.siteId, ctx.site.id), isNull(apiKeys.revokedAt)));
    if (n >= 50) return { ok: false, error: "Maksimal 50 kunci aktif." };
    const key = `cms_${randomBytes(24).toString("base64url")}`;
    await db.insert(apiKeys).values({ siteId: ctx.site.id, name: label, prefix: key.slice(0, 10), keyHash: createHash("sha256").update(key).digest("hex"), createdBy: ctx.user.id });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "api.key_created", entityType: "api_key", summary: `Membuat API key “${label}”` });
    done();
    return { ok: true, data: { key }, message: "API key dibuat" };
  } catch (e) {
    return fail(e);
  }
}

export async function revokeApiKeyAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("api.manage");
    const [k] = await db.update(apiKeys).set({ revokedAt: new Date() }).where(and(eq(apiKeys.id, z.uuid().parse(id)), eq(apiKeys.siteId, ctx.site.id), isNull(apiKeys.revokedAt))).returning({ name: apiKeys.name });
    if (!k) return { ok: false, error: "Kunci tidak ditemukan" };
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "api.key_revoked", entityType: "api_key", entityId: id, summary: `Mencabut API key “${k.name}”` });
    done();
    return { ok: true, message: "Kunci dicabut" };
  } catch (e) {
    return fail(e);
  }
}

const eventKeys = Object.keys(WEBHOOK_EVENTS) as [keyof typeof WEBHOOK_EVENTS, ...(keyof typeof WEBHOOK_EVENTS)[]];
const webhookSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Beri nama webhook").max(80),
  url: z.url("URL tidak valid").max(500),
  events: z.array(z.enum(eventKeys)).min(1, "Pilih minimal satu peristiwa"),
  active: z.boolean(),
});

export async function saveWebhookAction(input: { id?: string; name: string; url: string; events: string[]; active: boolean }): Promise<ActionResult<{ id: string; secret?: string }>> {
  try {
    const ctx = await assertPermission("api.manage");
    const v = webhookSchema.parse(input);
    try {
      await assertPublicUrl(v.url);
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "URL tidak valid" };
    }
    if (v.id) {
      const [w] = await db.update(webhooks).set({ name: v.name, url: v.url, events: v.events, active: v.active, ...(v.active ? { failures: 0 } : {}) })
        .where(and(eq(webhooks.id, v.id), eq(webhooks.siteId, ctx.site.id))).returning({ id: webhooks.id });
      if (!w) return { ok: false, error: "Webhook tidak ditemukan" };
      done();
      return { ok: true, data: { id: w.id }, message: "Webhook disimpan" };
    }
    const [{ n }] = await db.select({ n: count() }).from(webhooks).where(eq(webhooks.siteId, ctx.site.id));
    if (n >= 20) return { ok: false, error: "Maksimal 20 webhook." };
    const secret = `whsec_${randomBytes(24).toString("base64url")}`;
    const [w] = await db.insert(webhooks).values({ siteId: ctx.site.id, name: v.name, url: v.url, events: v.events, active: v.active, secret }).returning({ id: webhooks.id });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "api.webhook_created", entityType: "webhook", entityId: w.id, summary: `Membuat webhook “${v.name}”` });
    done();
    return { ok: true, data: { id: w.id, secret }, message: "Webhook dibuat" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteWebhookAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("api.manage");
    const [w] = await db.delete(webhooks).where(and(eq(webhooks.id, z.uuid().parse(id)), eq(webhooks.siteId, ctx.site.id))).returning({ name: webhooks.name });
    if (!w) return { ok: false, error: "Webhook tidak ditemukan" };
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "api.webhook_deleted", entityType: "webhook", entityId: id, summary: `Menghapus webhook “${w.name}”` });
    done();
    return { ok: true, message: "Webhook dihapus" };
  } catch (e) {
    return fail(e);
  }
}

export async function testWebhookAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("api.manage");
    const [w] = await db.select().from(webhooks).where(and(eq(webhooks.id, z.uuid().parse(id)), eq(webhooks.siteId, ctx.site.id)));
    if (!w) return { ok: false, error: "Webhook tidak ditemukan" };
    const r = await deliver(w, "ping", { message: "Uji webhook dari CMS", site: ctx.site.name });
    done();
    return r.ok ? { ok: true, message: `Berhasil (${r.status})` } : { ok: false, error: `Gagal: ${r.status}` };
  } catch (e) {
    return fail(e);
  }
}

/** Shows a new secret once and invalidates the old one. */
export async function rotateWebhookSecretAction(id: string): Promise<ActionResult<{ secret: string }>> {
  try {
    const ctx = await assertPermission("api.manage");
    const secret = `whsec_${randomBytes(24).toString("base64url")}`;
    const [w] = await db.update(webhooks).set({ secret }).where(and(eq(webhooks.id, z.uuid().parse(id)), eq(webhooks.siteId, ctx.site.id))).returning({ id: webhooks.id });
    if (!w) return { ok: false, error: "Webhook tidak ditemukan" };
    return { ok: true, data: { secret }, message: "Secret baru dibuat" };
  } catch (e) {
    return fail(e);
  }
}
