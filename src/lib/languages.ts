/**
 * Language names shown in the admin. A fixed table, because Intl.DisplayNames
 * answers differently in Node and in each browser (e.g. "ban"), which breaks
 * hydration and shows raw codes on some servers.
 */
export const LANGUAGE_NAMES: Record<string, string> = {
  id: "Indonesia", en: "Inggris", ms: "Melayu", jv: "Jawa", su: "Sunda", ban: "Bali", ar: "Arab", zh: "Mandarin", ja: "Jepang",
  ko: "Korea", fr: "Prancis", de: "Jerman", es: "Spanyol", nl: "Belanda", pt: "Portugis", ru: "Rusia", hi: "Hindi", th: "Thai", vi: "Vietnam",
};
/** Each language's name in itself, for the public language switcher. */
export const NATIVE_NAMES: Record<string, string> = {
  id: "Bahasa Indonesia", en: "English", ms: "Bahasa Melayu", jv: "Basa Jawa", su: "Basa Sunda", ban: "Basa Bali", ar: "العربية", zh: "中文", ja: "日本語",
  ko: "한국어", fr: "Français", de: "Deutsch", es: "Español", nl: "Nederlands", pt: "Português", ru: "Русский", hi: "हिन्दी", th: "ไทย", vi: "Tiếng Việt",
};
export const COMMON_LANGUAGES = Object.keys(LANGUAGE_NAMES);
export const languageLabel = (code: string) => LANGUAGE_NAMES[code] ?? LANGUAGE_NAMES[code.split("-")[0]] ?? code;
