import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { apiKeys, webhooks } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { getPublicBaseUrl } from "@/lib/site-url";
import { PageHeader } from "@/components/admin/page-header";
import { WEBHOOK_EVENTS } from "@/lib/webhooks";
import { ApiManager } from "./api-manager";

export const metadata = { title: "API & Webhook" };

export default async function ApiPage() {
  const ctx = await requireAdmin("api.manage");
  const [settings, keys, hooks, base] = await Promise.all([
    getSettings(ctx.site.id),
    db.select({ id: apiKeys.id, name: apiKeys.name, prefix: apiKeys.prefix, lastUsedAt: apiKeys.lastUsedAt, createdAt: apiKeys.createdAt })
      .from(apiKeys).where(and(eq(apiKeys.siteId, ctx.site.id), isNull(apiKeys.revokedAt))).orderBy(desc(apiKeys.createdAt)),
    db.select({ id: webhooks.id, name: webhooks.name, url: webhooks.url, events: webhooks.events, active: webhooks.active, lastStatus: webhooks.lastStatus, lastAt: webhooks.lastAt, failures: webhooks.failures })
      .from(webhooks).where(eq(webhooks.siteId, ctx.site.id)).orderBy(desc(webhooks.createdAt)),
    getPublicBaseUrl(ctx.site.id),
  ]);
  const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: settings.general.timezone });
  return (
    <>
      <PageHeader title="API & Webhook" description="Pakai konten website ini dari aplikasi lain (headless), dan kabari layanan lain saat konten berubah." />
      <ApiManager
        apiBase={`${base.replace(/\/$/, "")}/api/v1`}
        settings={settings.api}
        keys={keys.map((k) => ({ ...k, lastUsed: k.lastUsedAt ? fmt.format(k.lastUsedAt) : null, created: fmt.format(k.createdAt) }))}
        hooks={hooks.map((h) => ({ ...h, last: h.lastAt ? fmt.format(h.lastAt) : null }))}
        events={WEBHOOK_EVENTS}
      />
    </>
  );
}
