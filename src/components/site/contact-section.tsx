/**
 * Everything under a "Kontak" page: the contact form (Settings → Form Kontak)
 * followed by the email/social card. Used by every theme's Page template.
 */
import { getSettings } from "@/lib/settings";
import { antispamProps } from "@/lib/antispam";
import type { SiteContext } from "@/themes/types";
import { ContactCard } from "./contact-card";
import { ContactForm } from "./contact-form";

export async function ContactSection({ site }: { site: SiteContext }) {
  const s = await getSettings(site.siteId);
  return (
    <>
      {s.contact.enabled && <ContactForm heading={s.contact.heading} intro={s.contact.intro} askSubject={s.contact.askSubject} antispam={antispamProps(s.antispam, "contact")} />}
      <ContactCard site={site} />
    </>
  );
}
