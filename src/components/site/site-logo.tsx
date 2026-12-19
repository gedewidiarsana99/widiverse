/* eslint-disable @next/next/no-img-element */
import type { SiteContext } from "@/themes/types";

/**
 * Site logo image. With a dark-mode variant both images are rendered and CSS
 * (the `.dark` class on <html>) picks one, so there is no flash on load.
 */
export function SiteLogoImage({ site, className = "h-8 w-auto" }: { site: Pick<SiteContext, "name" | "logoUrl" | "logoDarkUrl">; className?: string }) {
  const light = site.logoUrl || site.logoDarkUrl;
  if (!light) return null;
  if (!site.logoDarkUrl || site.logoDarkUrl === light) return <img src={light} alt={site.name} className={className} />;
  return (
    <>
      <img src={light} alt={site.name} className={`${className} dark:hidden`} />
      <img src={site.logoDarkUrl} alt={site.name} className={`${className} hidden dark:block`} />
    </>
  );
}
