/** Colour + icon for a category, shared by server and client parts of the "Tekno" theme. */
import { AppWindow, Briefcase, Code2, Globe, Hash, Monitor, Smartphone, Wifi, type LucideIcon } from "lucide-react";

export type CatVisual = { color: string; Icon: LucideIcon };

const RULES: { test: RegExp; color: string; Icon: LucideIcon }[] = [
  { test: /android|ponsel|hp|mobile|smartphone|iphone|ios/, color: "#10b981", Icon: Smartphone },
  { test: /komputer|computer|laptop|windows|pc|hardware/, color: "#f43f5e", Icon: Monitor },
  { test: /internet|online|web(?!-?dev)|wifi-?id/, color: "#3b82f6", Icon: Globe },
  { test: /software|aplikasi|app|office|excel|word/, color: "#8b5cf6", Icon: AppWindow },
  { test: /mikrotik|jaringan|network|router|wifi/, color: "#06b6d4", Icon: Wifi },
  { test: /develop|coding|program|kode|code|teknologi|tech/, color: "#3b82f6", Icon: Code2 },
  { test: /bisnis|business|usaha|keuangan|finance/, color: "#f97316", Icon: Briefcase },
  { test: /umum|general|lainnya|misc/, color: "#f59e0b", Icon: Hash },
];

const FALLBACK = ["#f59e0b", "#f43f5e", "#10b981", "#3b82f6", "#8b5cf6", "#06b6d4", "#f97316", "#ec4899"];

export function catVisual(cat: { slug: string; name: string }, index = 0): CatVisual {
  const key = `${cat.slug} ${cat.name}`.toLowerCase();
  const hit = RULES.find((r) => r.test.test(key));
  return hit ? { color: hit.color, Icon: hit.Icon } : { color: FALLBACK[index % FALLBACK.length], Icon: Hash };
}

/** `rgba`-like tint of a hex colour via color-mix (works in every modern browser). */
export const tint = (hex: string, pct: number) => `color-mix(in srgb, ${hex} ${pct}%, transparent)`;
