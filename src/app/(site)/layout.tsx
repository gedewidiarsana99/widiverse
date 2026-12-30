import type { Metadata } from "next";
import Script from "next/script";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { canonicalRedirect, REQUEST_PATH_HEADER } from "@/lib/canonical-host";
import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";
import { getSiteContext } from "@/modules/public/queries";
import { getThemeModule } from "@/themes/registry";
import { ThemeStyle } from "@/themes/shared/parts";
import { CodeInjector } from "@/components/site/code-injector";
import { ImageLightbox } from "@/components/site/image-lightbox";
import { BackToTop } from "@/components/site/back-to-top";
import { AdsenseLoader } from "@/components/site/adsense-loader";
import { SitePlugins } from "@/components/site/site-plugins";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSite();
  if (!site) return {};
  const s = await getSettings(site.id);
  return {
    metadataBase: new URL(s.general.siteUrl || site.baseUrl),
    icons: s.general.faviconUrl ? { icon: s.general.faviconUrl } : undefined,
    verification: {
      google: s.analytics.googleSiteVerification || undefined,
      other: {
        ...(s.analytics.bingSiteVerification ? { "msvalidate.01": s.analytics.bingSiteVerification } : {}),
        ...(s.analytics.ahrefsSiteVerification ? { "ahrefs-site-verification": s.analytics.ahrefsSiteVerification } : {}),
      },
    },
  };
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const site = await getPublicSite();
  if (!site) notFound();
  const to = canonicalRedirect((await getSettings(site.id)).general.siteUrl, site.host, (await headers()).get(REQUEST_PATH_HEADER));
  if (to) permanentRedirect(to);
  const [ctx, s] = await Promise.all([getSiteContext(site), getSettings(site.id)]);
  const theme = getThemeModule(ctx.codeTheme);
  const ga = s.analytics.googleAnalyticsId;
  const gtm = s.analytics.googleTagManagerId;
  return (
    <>
      <ThemeStyle config={ctx.config} />
      {ctx.previewing && (
        <div className="fixed inset-x-0 bottom-0 z-50 flex items-center justify-center gap-3 bg-black px-4 py-2 text-sm text-white">
          Pratinjau tema <b>{ctx.themeKey}</b> — hanya terlihat oleh Anda.
          <Link href="/api/theme-preview?exit=1" className="underline">Keluar pratinjau</Link>
        </div>
      )}
      {theme.Layout({ site: ctx, children })}
      {ga && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" />
          <Script id="ga" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga}');`}</Script>
        </>
      )}
      {gtm && <Script id="gtm" strategy="afterInteractive">{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');`}</Script>}
      {s.plugins.imageLightbox && <ImageLightbox />}
      {s.plugins.backToTop && <BackToTop />}
      <SitePlugins readingProgress={s.plugins.readingProgress} copyCode={s.plugins.copyCode} />
      {ctx.ads && !ctx.ads.placeholder && <AdsenseLoader nonPersonalized={ctx.ads.nonPersonalized} />}
      <CodeInjector html={s.code.head} target="head" />
      <CodeInjector html={s.code.bodyEnd} target="body" />
    </>
  );
}
