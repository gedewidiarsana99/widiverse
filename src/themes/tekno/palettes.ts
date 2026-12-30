/**
 * Colour palettes for the Tekno theme. Each is built on an open-source colour
 * system (MIT-licensed) rather than copied from a website:
 * - grafit: Radix Colors (gray + teal) — neutral graphite, teal accent
 * - nord:   Nord (Polar Night + Frost) — cool slate-blue, frost accent
 * - mocha:  Catppuccin (Mocha / Latte) — soft indigo-violet, mauve accent
 * - navy:   the original navy + blue palette
 * All text colours meet WCAG AA (≥ 4.5:1) on their card background.
 */
export type PaletteKey = "grafit" | "nord" | "mocha" | "navy";

type Tokens = { bg: string; card: string; chip: string; line: string; text: string; head: string; mute: string; link: string; cta: string; pre: string; gradA: string; gradB: string };

export const PALETTES: Record<PaletteKey, { label: string; light: Tokens; dark: Tokens }> = {
  grafit: {
    label: "Grafit & Teal",
    light: { bg: "#fafafa", card: "#ffffff", chip: "#f1f1f2", line: "#e4e4e7", text: "#3f3f46", head: "#18181b", mute: "#686870", link: "#0f766e", cta: "#0f766e", pre: "#141517", gradA: "#2dd4bf", gradB: "#0f766e" },
    dark: { bg: "#111214", card: "#18191c", chip: "#212226", line: "#2a2c30", text: "#c9cbcf", head: "#eeeff1", mute: "#9a9da3", link: "#2dd4bf", cta: "#0f766e", pre: "#0b0c0d", gradA: "#5eead4", gradB: "#0f766e" },
  },
  nord: {
    label: "Nord",
    light: { bg: "#eceff4", card: "#ffffff", chip: "#e5e9f0", line: "#d8dee9", text: "#3b4252", head: "#2e3440", mute: "#5b6579", link: "#3f6496", cta: "#4c6a92", pre: "#2e3440", gradA: "#88c0d0", gradB: "#4c6a92" },
    dark: { bg: "#242933", card: "#2e3440", chip: "#353c4a", line: "#3b4252", text: "#d8dee9", head: "#eceff4", mute: "#a2abbc", link: "#88c0d0", cta: "#4c6a92", pre: "#1f232b", gradA: "#8fbcbb", gradB: "#5e81ac" },
  },
  mocha: {
    label: "Mocha (ungu lembut)",
    light: { bg: "#eff1f5", card: "#ffffff", chip: "#e6e9ef", line: "#dce0e8", text: "#4c4f69", head: "#303446", mute: "#6c6f85", link: "#8839ef", cta: "#8839ef", pre: "#1e1e2e", gradA: "#cba6f7", gradB: "#8839ef" },
    dark: { bg: "#181825", card: "#1e1e2e", chip: "#262637", line: "#313244", text: "#bac2de", head: "#cdd6f4", mute: "#9399b2", link: "#cba6f7", cta: "#8839ef", pre: "#11111b", gradA: "#f5c2e7", gradB: "#8839ef" },
  },
  navy: {
    label: "Navy (lama)",
    light: { bg: "#f8fafc", card: "#ffffff", chip: "#eef2f7", line: "#e2e8f0", text: "#334155", head: "#0f172a", mute: "#64748b", link: "#2563eb", cta: "#2563eb", pre: "#060b16", gradA: "#60a5fa", gradB: "#2563eb" },
    dark: { bg: "#0b1220", card: "#0f1a2e", chip: "#111d33", line: "#1c2942", text: "#cbd5e1", head: "#f1f5f9", mute: "#94a3b8", link: "#60a5fa", cta: "#2563eb", pre: "#060b16", gradA: "#60a5fa", gradB: "#2563eb" },
  },
};

const vars = (t: Tokens) =>
  `--tk-bg:${t.bg};--tk-card:${t.card};--tk-chip:${t.chip};--tk-line:${t.line};--tk-text:${t.text};--tk-head:${t.head};--tk-mute:${t.mute};--tk-link:${t.link};--tk-cta:${t.cta};--tk-pre:${t.pre};--tk-grad-a:${t.gradA};--tk-grad-b:${t.gradB}`;

/** CSS custom properties for the chosen palette (light + dark). */
export function paletteCss(key: string | undefined): string {
  const p = PALETTES[(key as PaletteKey) in PALETTES ? (key as PaletteKey) : "grafit"];
  return [
    `:root{--background:${p.light.bg};--foreground:${p.light.text}}`,
    `.dark{--background:${p.dark.bg};--foreground:${p.dark.text};--border:${p.dark.line};--muted:${p.dark.chip};--muted-foreground:${p.dark.mute}}`,
    `.tk,.tk-vars{${vars(p.light)}}`,
    `.dark .tk,.dark .tk-vars{${vars(p.dark)}}`,
  ].join("\n");
}
