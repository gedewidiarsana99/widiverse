/**
 * Public-site tenant resolution: maps the request Host header to a website.
 * Unknown hosts fall back to the default site (single-site installs just work).
 */
import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { siteDomains, sites } from "@/db/schema";
import { publicCache } from "./public-cache";

export type PublicSite = typeof sites.$inferSelect & { host: string; baseUrl: string };

export const getPublicSite = cache(async (): Promise<PublicSite | null> => {
  const h = await headers();
  const rawHost = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const host = rawHost.split(",")[0].trim().toLowerCase();
  const domain = host.replace(/:\d+$/, "");
  const proto = h.get("x-forwarded-proto") ?? (domain === "localhost" || domain === "127.0.0.1" ? "http" : "https");

  const site = await siteForDomain(domain);
  if (!site) return null;
  return { ...site, host, baseUrl: `${proto}://${host}` };
});

/** The site for a domain (or the default site). Shared between requests. */
const siteForDomain = publicCache("site-for-domain", async (domain: string) => {
  const [match] = await db
    .select({ site: sites })
    .from(siteDomains)
    .innerJoin(sites, eq(sites.id, siteDomains.siteId))
    .where(and(eq(siteDomains.domain, domain), isNull(sites.deletedAt)))
    .limit(1);
  let site = match?.site;
  if (!site) [site] = await db.select().from(sites).where(and(eq(sites.isDefault, true), isNull(sites.deletedAt))).limit(1);
  return site ?? null;
});
