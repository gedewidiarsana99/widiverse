"use client";
import { useEffect } from "react";

/** Injects admin-provided HTML/JS (Settings → Custom code). Scripts execute because they're created via Range. */
export function CodeInjector({ html, target }: { html: string; target: "head" | "body" }) {
  useEffect(() => {
    if (!html.trim()) return;
    const el = target === "head" ? document.head : document.body;
    const frag = document.createRange().createContextualFragment(html);
    const nodes = Array.from(frag.childNodes);
    el.append(frag);
    return () => nodes.forEach((n) => n.parentNode?.removeChild(n));
  }, [html, target]);
  return null;
}
