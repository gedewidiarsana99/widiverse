"use client";
import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

/** Floating "back to top" button; appears after scrolling down a screen or so. */
export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > Math.max(500, window.innerHeight * 0.8));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <button
      type="button"
      aria-label="Kembali ke atas"
      title="Kembali ke atas"
      tabIndex={show ? 0 : -1}
      aria-hidden={!show}
      onClick={(e) => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        e.currentTarget.blur(); // the button hides at the top; don't leave focus on it
      }}
      className={`back-to-top tk-vars fixed bottom-5 right-5 z-40 flex size-12 items-center justify-center rounded-full shadow-lg transition duration-300 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 sm:bottom-6 sm:right-6 ${show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}
    >
      <ArrowUp className="size-5" strokeWidth={2.5} />
    </button>
  );
}
