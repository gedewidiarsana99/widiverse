"use client";
/**
 * Fills AdSense units after they appear in the DOM — on first load and after
 * every client-side navigation — by pushing once per new <ins class="adsbygoogle">.
 * Units in hidden containers (width 0) wait until they become visible.
 */
import { useEffect } from "react";

declare global {
  interface Window {
    adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number };
  }
}

export function AdsenseLoader({ nonPersonalized }: { nonPersonalized?: boolean }) {
  useEffect(() => {
    if (nonPersonalized) (window.adsbygoogle = window.adsbygoogle || []).requestNonPersonalizedAds = 1;
    let raf = 0;
    const fill = () => {
      raf = 0;
      document.querySelectorAll<HTMLModElement>("ins.adsbygoogle:not([data-adsbygoogle-status]):not([data-cms-pushed])").forEach((el) => {
        if (!el.offsetWidth) return;
        el.dataset.cmsPushed = "1";
        try {
          (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch {
          /* ad blocker or no fill */
        }
      });
    };
    const schedule = () => void (raf ||= requestAnimationFrame(fill));
    schedule();
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    return () => {
      mo.disconnect();
      window.removeEventListener("resize", schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [nonPersonalized]);
  return null;
}
