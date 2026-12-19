import type { ThemeManifest } from "./types";

/** Code themes shipped with the CMS. Keep in sync with `src/themes/registry.tsx`. */
export const THEME_MANIFESTS: ThemeManifest[] = [
  {
    key: "default",
    name: "Aurora",
    version: "1.0.0",
    description: "Tema blog yang bersih dan fokus pada tulisan, dengan sidebar opsional.",
    author: "CMS Core",
    defaults: { primaryColor: "#4f46e5", homepageLayout: "list", sidebar: "right", bodyFont: "inter" },
  },
  {
    key: "magazine",
    name: "Headline",
    version: "1.0.0",
    description: "Tata letak majalah/berita dengan artikel unggulan dan grid kartu.",
    author: "CMS Core",
    defaults: { primaryColor: "#dc2626", homepageLayout: "magazine", sidebar: "right", headingFont: "serif", headerStyle: "centered" },
  },
  {
    key: "minimal",
    name: "Paper",
    version: "1.0.0",
    description: "Tema minimalis satu kolom bergaya esai, tipografi serif.",
    author: "CMS Core",
    defaults: { primaryColor: "#111827", homepageLayout: "list", sidebar: "none", bodyFont: "serif", headingFont: "serif" },
  },
  {
    key: "tekno",
    name: "Tekno",
    version: "1.0.0",
    description: "Blog teknologi gelap dengan pilihan palet (Grafit, Nord, Mocha): judul serif, grid kartu 3 kolom, pencarian ⌘K, daftar isi lengket, halaman kategori, dan footer lengkap.",
    author: "CMS Core",
    defaults: { primaryColor: "#0f766e", accentColor: "#2dd4bf", palette: "grafit", headingFont: "serif", bodyFont: "inter", homepageLayout: "grid", sidebar: "none", colorMode: "dark", showPoweredBy: false },
  },
];
