import "server-only";
import { cache } from "react";
import { auth } from "@/auth";
import { getSettings } from "@/lib/settings";
import type { AdsRuntime } from "@/lib/ads";

/** Ad configuration for this request, or null when no ads may be shown. */
export const getAdsRuntime = cache(async (siteId: string): Promise<AdsRuntime | null> => {
  const a = (await getSettings(siteId)).ads;
  if (!a.enabled || !a.publisherId) return null;
  // Signed-in editors would otherwise see (and might click) their own ads.
  if (a.hideForLoggedIn && (await auth().catch(() => null))?.user) return null;
  return {
    client: a.publisherId,
    autoAds: a.autoAds,
    slots: {
      beforeContent: a.slotBeforeContent || undefined,
      inArticle: a.slotInArticle || undefined,
      afterContent: a.slotAfterContent || undefined,
      listing: a.slotListing || undefined,
      sidebar: a.slotSidebar || undefined,
    },
    label: a.label === "none" ? null : a.label,
    test: a.testMode,
    nonPersonalized: a.nonPersonalized,
    placeholder: process.env.NODE_ENV !== "production",
    inArticleEvery: a.inArticleEvery,
    inArticleMax: a.inArticleMax,
    minWords: a.minWords,
    showOnPages: a.showOnPages,
  };
});
