/** Rough user-agent parsing for analytics and the device list (no dependency). */
export function parseUserAgent(ua: string) {
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser\//.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\/|CriOS\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "Lainnya";
  const device = /iPad|Tablet|(Android(?!.*Mobile))/.test(ua) ? "Tablet" : /Mobi|iPhone|Android/.test(ua) ? "Ponsel" : "Desktop";
  return { browser, os, device };
}
