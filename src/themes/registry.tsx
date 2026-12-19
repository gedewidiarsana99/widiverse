/**
 * Theme registry. To add a code theme: create `src/themes/<key>/index.tsx`
 * exporting a ThemeModule, add its manifest to `manifests.ts`, register it
 * here, then run `npm run db:seed` to list it in the admin.
 */
import type { ThemeModule } from "./types";
import defaultTheme from "./default";
import magazine from "./magazine";
import minimal from "./minimal";
import tekno from "./tekno";

const REGISTRY: Record<string, ThemeModule> = {
  default: defaultTheme,
  magazine,
  minimal,
  tekno,
};

export function getThemeModule(codeTheme: string): ThemeModule {
  return REGISTRY[codeTheme] ?? REGISTRY.default;
}
