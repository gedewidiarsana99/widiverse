import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";
import { issueFormToken } from "@/lib/antispam";
import { buildMetadata } from "@/modules/seo/metadata";
import { NewsletterForm } from "@/components/site/newsletter-form";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSite();
  if (!site) return {};
  const s = await getSettings(site.id);
  return buildMetadata({ site, title: s.newsletter.formTitle, description: s.newsletter.formText, path: "/newsletter" });
}

export default async function NewsletterPage() {
  const site = await getPublicSite();
  if (!site) notFound();
  const s = await getSettings(site.id);
  if (!s.newsletter.enabled) notFound();
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12 sm:py-20">
      <NewsletterForm title={s.newsletter.formTitle} text={s.newsletter.formText} token={issueFormToken("newsletter")} />
    </div>
  );
}
