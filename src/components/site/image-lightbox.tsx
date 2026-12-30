"use client";
/**
 * Full-page image viewer for images inside article/page content (`.prose-cms img`).
 * Mounted once in the site layout and driven by event delegation, so it works for
 * every theme (code or JSON) without changes to the templates.
 *
 * - Click an image → opens full page. Click the backdrop, × or Esc → closes.
 * - Several images in the same content → ‹ › buttons, ← → keys, swipe on touch.
 * - Click the opened image (or press Z / +) → toggles 1:1 zoom; drag or scroll to pan.
 * - Images wrapped in a link to another page keep working as links.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Item = { src: string; alt: string; caption: string };

const CONTENT_SELECTOR = ".prose-cms";
const IMAGE_FILE = /\.(avif|webp|png|jpe?g|gif|svg)(\?.*)?$/i;

function itemFor(img: HTMLImageElement): Item {
  const link = img.closest("a");
  const linked = link && IMAGE_FILE.test(link.getAttribute("href") ?? "") ? link.href : null;
  const caption = img.closest("figure")?.querySelector("figcaption")?.textContent?.trim() ?? "";
  // Only real captions: alt/title are often a file name such as "image" or "IMG_2041".
  const title = img.title.trim();
  const titleCaption = title.includes(" ") && title !== img.alt.trim() ? title : "";
  // img.src, not currentSrc: the viewer shows the full-size file, not the small srcset variant.
  return { src: linked ?? img.src, alt: img.alt, caption: caption || titleCaption };
}

/** Images of one content block that are worth zooming (skips icons/emoji-sized images). */
function zoomable(root: Element): HTMLImageElement[] {
  return [...root.querySelectorAll<HTMLImageElement>("img")].filter((img) => {
    if (img.closest("[data-no-zoom]")) return false;
    const link = img.closest("a");
    if (link && !IMAGE_FILE.test(link.getAttribute("href") ?? "")) return false;
    if (!img.complete || !img.naturalWidth) return true; // not loaded yet (lazy): assume a real picture
    return img.naturalWidth >= 120;
  });
}

export function ImageLightbox() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const open = items !== null;
  const count = items?.length ?? 0;
  const item = items?.[index];

  const close = useCallback(() => {
    setItems(null);
    setZoomed(false);
    lastFocus.current?.focus?.();
  }, []);
  const go = useCallback(
    (delta: number) => {
      if (count < 2) return;
      setIndex((i) => (i + delta + count) % count);
      setZoomed(false);
      setLoaded(false);
      setNatural(null);
    },
    [count],
  );

  // Mark zoomable images (cursor) and open on click — delegated, survives client navigation.
  useEffect(() => {
    const mark = () => {
      for (const root of document.querySelectorAll(CONTENT_SELECTOR)) for (const img of zoomable(root)) img.classList.add("cms-zoomable");
    };
    mark();
    const onLoad = (e: Event) => {
      if (e.target instanceof HTMLImageElement && e.target.closest(CONTENT_SELECTOR)) mark();
    };
    const observer = new MutationObserver(mark);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("load", onLoad, true);

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const img = (e.target as Element | null)?.closest?.("img");
      const root = img?.closest(CONTENT_SELECTOR);
      if (!img || !root) return;
      const list = zoomable(root);
      const at = list.indexOf(img as HTMLImageElement);
      if (at < 0) return;
      e.preventDefault();
      lastFocus.current = document.activeElement as HTMLElement | null;
      setItems(list.map(itemFor));
      setIndex(at);
      setZoomed(false);
      setLoaded(false);
      setNatural(null);
    };
    document.addEventListener("click", onClick);
    return () => {
      observer.disconnect();
      document.removeEventListener("load", onLoad, true);
      document.removeEventListener("click", onClick);
    };
  }, []);

  // Keyboard, scroll lock and focus while open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "z" || e.key === "Z" || e.key === "+" || e.key === "=") setZoomed((z) => !z);
      else if (e.key === "-") setZoomed(false);
    };
    document.addEventListener("keydown", onKey);
    const { overflow, paddingRight } = document.body.style;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
    };
  }, [open, close, go]);

  // Available area for the picture (stage minus its padding), kept current on resize.
  useEffect(() => {
    const el = stageRef.current;
    if (!open || !el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      setBox((b) => (b && b.w === w && b.h === h ? b : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, zoomed]);

  // When zooming in, centre the view on the image.
  useEffect(() => {
    const el = stageRef.current;
    if (zoomed && el) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
    }
  }, [zoomed]);

  if (!open || !item) return null;

  // Fit: as large as the screen allows (small images are scaled up, up to 4×).
  // Zoom: twice the fit size, or the original pixels when those are larger.
  const fitScale = natural && box ? Math.min(box.w / natural.w, box.h / natural.h, 4) : 1;
  const size = natural
    ? zoomed
      ? { width: Math.round(natural.w * Math.max(1, fitScale * 2)), height: Math.round(natural.h * Math.max(1, fitScale * 2)) }
      : { width: Math.round(natural.w * fitScale), height: Math.round(natural.h * fitScale) }
    : undefined;

  const onPointerDown = (e: React.PointerEvent) => {
    const el = stageRef.current;
    if (!zoomed || !el || e.pointerType === "touch") return;
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false };
    el.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = stageRef.current;
    if (!d || !el) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    el.scrollLeft = d.left - dx;
    el.scrollTop = d.top - dy;
  };
  const onPointerUp = () => {
    setTimeout(() => (drag.current = null), 0);
  };
  const onImageClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (drag.current?.moved) return;
    setZoomed((z) => !z);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.alt || "Gambar"}
      className="cms-lightbox fixed inset-0 z-[200] flex flex-col bg-black text-white"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = touch.current;
        touch.current = null;
        if (!t || zoomed) return;
        const dx = e.changedTouches[0].clientX - t.x;
        const dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
        else if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.5) close();
      }}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 text-sm text-white/80">
        <span className="tabular-nums">{count > 1 ? `${index + 1} / ${count}` : ""}</span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setZoomed((z) => !z)} className="cms-lb-btn" aria-label={zoomed ? "Perkecil" : "Perbesar"} title={zoomed ? "Perkecil (Z)" : "Perbesar (Z)"}>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
              {!zoomed && <path d="M11 8v6" />}
              <path d="M8 11h6" />
            </svg>
          </button>
          <a href={item.src} target="_blank" rel="noopener" className="cms-lb-btn" aria-label="Buka gambar asli di tab baru" title="Buka gambar asli">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M14 4h6v6" />
              <path d="M20 4 11 13" />
              <path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
            </svg>
          </a>
          <button ref={closeRef} type="button" onClick={close} className="cms-lb-btn" aria-label="Tutup" title="Tutup (Esc)">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className={`relative flex min-h-0 flex-1 ${zoomed ? "cursor-grab overflow-auto active:cursor-grabbing" : "items-center justify-center overflow-hidden px-2 pb-2 sm:px-16"}`}
        onClick={() => !zoomed && close()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {!loaded && <div className="absolute inset-0 m-auto size-8 animate-spin rounded-full border-2 border-white/25 border-t-white" aria-hidden />}
        {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary content image at its own size */}
        <img
          key={item.src}
          src={item.src}
          alt={item.alt}
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            setNatural({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
            setLoaded(true);
          }}
          onClick={onImageClick}
          className={
            zoomed
              ? "m-auto block max-w-none shrink-0 cursor-zoom-out select-none"
              : `block max-w-none shrink-0 cursor-zoom-in select-none transition-opacity duration-200 ${loaded && natural ? "opacity-100" : "opacity-0"}`
          }
          style={size}
        />

        {count > 1 && !zoomed && (
          <>
            <button type="button" onClick={(e) => (e.stopPropagation(), go(-1))} className="cms-lb-btn cms-lb-nav left-2 sm:left-4" aria-label="Gambar sebelumnya">
              <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button type="button" onClick={(e) => (e.stopPropagation(), go(1))} className="cms-lb-btn cms-lb-nav right-2 sm:right-4" aria-label="Gambar berikutnya">
              <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </>
        )}
      </div>

      {item.caption && !zoomed && <p className="shrink-0 px-6 pt-2 pb-5 text-center text-sm text-white/80">{item.caption}</p>}
    </div>,
    document.body,
  );
}
