import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { siteDomains } from "@/db/schema";
import { getSettings } from "./settings";

/** Public base URL of a site: settings.general.siteUrl → primary domain → APP_URL. */
export async function getPublicBaseUrl(siteId: string): Promise<string> {
  const s = await getSettings(siteId);
  if (s.general.siteUrl) return s.general.siteUrl.replace(/\/$/, "");
  const [d] = await db.select().from(siteDomains).where(and(eq(siteDomains.siteId, siteId), eq(siteDomains.isPrimary, true))).limit(1);
  if (d && d.domain !== "localhost") return `https://${d.domain}`;
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
