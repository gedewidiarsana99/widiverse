"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** Browser-side parts of the built-in plugins (src/lib/plugins.ts). */
export function SitePlugins({ readingProgress, copyCode }: { readingProgress: boolean; copyCode: boolean }) {
  const pathname = usePathname();
  const bar = useRef<HTMLDivElement>(null);

  // Reading progress: measured over the article content when there is one.
  useEffect(() => {
    if (!readingProgress) return;
    const el = document.querySelector<HTMLElement>(".prose-cms");
    const b = bar.current;
    if (!b) return;
    b.hidden = !el;
    if (!el) return;
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.6;
      b.style.transform = `scaleX(${total <= 0 ? 1 : Math.min(1, Math.max(0, -r.top / total))})`;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [readingProgress, pathname]);

  // "Copy" buttons on code blocks.
  useEffect(() => {
    if (!copyCode) return;
    const added: HTMLButtonElement[] = [];
    document.querySelectorAll<HTMLPreElement>(".prose-cms pre").forEach((pre) => {
      if (pre.dataset.cmsCopy) return;
      pre.dataset.cmsCopy = "1";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cms-copy-code";
      b.textContent = "Salin";
      b.addEventListener("click", () => {
        navigator.clipboard.writeText(pre.querySelector("code")?.innerText ?? pre.innerText).then(() => {
          b.textContent = "Tersalin";
          setTimeout(() => (b.textContent = "Salin"), 1500);
        });
      });
      pre.appendChild(b);
      added.push(b);
    });
    return () => added.forEach((b) => { delete b.parentElement?.dataset.cmsCopy; b.remove(); });
  }, [copyCode, pathname]);

  // "Copy link" in the share buttons (rendered as plain HTML on the server).
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-cms-copy]");
      if (!b) return;
      const label = b.textContent;
      navigator.clipboard.writeText(b.dataset.cmsCopy!).then(() => {
        b.textContent = "Tautan disalin";
        setTimeout(() => (b.textContent = label), 1500);
      });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  if (!readingProgress) return null;
  return <div ref={bar} hidden className="cms-reading-progress tk-vars" style={{ transform: "scaleX(0)" }} aria-hidden />;
}
