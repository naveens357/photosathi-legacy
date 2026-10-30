"use client";
/**
 * Eases a block in as it scrolls into view (D-056), its direct children
 * one after another (a short stagger).
 *
 * The page is first drawn fully visible, so search engines, people
 * without JavaScript and anything already on screen never wait. Only
 * blocks still below the window are hidden after load, then revealed when
 * they come into view. With "reduce motion" on, nothing is hidden at all.
 */
import { type ReactNode, useEffect, useRef, useState } from "react";

export function Reveal({
  children,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "ul";
}) {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<"idle" | "hidden" | "shown">("idle");

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // Already in view.
    setState("hidden");
    const observer = new IntersectionObserver(
      ([entry]) => {
        // Also when it is already above the window: a fast scroll can jump
        // past a block without it ever being "in view".
        if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
          setState("shown");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      ref={ref as never}
      data-reveal={state === "idle" ? undefined : state}
      className={className}
    >
      {children}
    </Tag>
  );
}
