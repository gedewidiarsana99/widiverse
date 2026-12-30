"use client";
/**
 * Cloudflare Turnstile widget. Renders nothing without a site key. The widget
 * puts its answer in a hidden `cf-turnstile-response` field inside the form.
 * Change `resetKey` (e.g. after a failed submit) to get a fresh challenge:
 * each answer can be verified only once.
 */
import { useEffect, useRef } from "react";

type TurnstileApi = { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void };
declare global {
  interface Window { turnstile?: TurnstileApi; __cmsTurnstile?: Promise<void> }
}

function load(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  return (window.__cmsTurnstile ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { window.__cmsTurnstile = undefined; reject(new Error("Turnstile gagal dimuat")); };
    document.head.appendChild(s);
  }));
}

export function Turnstile({ siteKey, resetKey }: { siteKey: string; resetKey?: unknown }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!siteKey || !el.current) return;
    let id: string | null = null;
    let cancelled = false;
    load().then(() => {
      if (cancelled || !el.current || !window.turnstile) return;
      id = window.turnstile.render(el.current, { sitekey: siteKey, theme: document.documentElement.classList.contains("dark") ? "dark" : "light", size: "flexible" });
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [siteKey, resetKey]);
  if (!siteKey) return null;
  return <div ref={el} className="min-h-[65px]" />;
}
