import { ADSENSE_SRC, adUnitHtml, type AdPlacement, type AdsRuntime } from "@/lib/ads";

/**
 * Loads the AdSense script on pages that are allowed to carry ads. Rendered
 * by content pages only, so Auto ads never appear on 404 or search pages.
 * React hoists and de-duplicates the async script.
 */
export function AdsenseScript({ ads }: { ads?: AdsRuntime | null }) {
  if (!ads || ads.placeholder) return null;
  return (
    <>
      {ads.nonPersonalized && <script dangerouslySetInnerHTML={{ __html: "(window.adsbygoogle=window.adsbygoogle||[]).requestNonPersonalizedAds=1;" }} />}
      <script async src={ADSENSE_SRC(ads.client)} crossOrigin="anonymous" />
    </>
  );
}

/** One responsive ad unit (renders nothing when the placement has no slot ID). */
export function AdSlot({ ads, placement, className }: { ads?: AdsRuntime | null; placement: AdPlacement; className?: string }) {
  if (!ads) return null;
  const html = adUnitHtml(ads, placement);
  if (!html) return null;
  return (
    <>
      <AdsenseScript ads={ads} />
      <div className={className} dangerouslySetInnerHTML={{ __html: html }} />
    </>
  );
}

/** Listing pages (home, category, tag, archive, author) — never search results. */
export function ListingAds({ ads, kind }: { ads?: AdsRuntime | null; kind?: string }) {
  if (!ads || kind === "search") return null;
  return (
    <>
      <AdsenseScript ads={ads} />
      <AdSlot ads={ads} placement="listing" className="my-10" />
    </>
  );
}
