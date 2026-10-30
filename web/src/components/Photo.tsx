"use client";
/**
 * A photo that loads lazily and fades in (D-054).
 *
 * Use it instead of a plain `<img>` for portfolio, card and avatar
 * pictures. Until the file arrives, the space shows a soft shimmer (the
 * `photo-loading` class) so the layout never jumps, and the browser only
 * fetches pictures near the screen (`loading="lazy"`). When it has
 * loaded, it fades in. Pass `loading="eager"` for the first, visible
 * picture of a page (the hero), which shouldn't wait. `alt` is required:
 * pass "" for decorative pictures whose subject is written next to them.
 */
import { type ComponentProps, useEffect, useRef, useState } from "react";

export function Photo({
  alt,
  className = "",
  loading = "lazy",
  onLoad,
  onError,
  ...props
}: ComponentProps<"img"> & { alt: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<"loading" | "done">("loading");

  // A cached picture can finish before React attaches onLoad; check once.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete) setState("done");
  }, []);

  return (
    // A plain <img>: media is already sized WebP from the API (D-006).
    <img
      ref={ref}
      alt={alt}
      loading={loading}
      decoding="async"
      className={`${className} ${state === "loading" ? "photo-loading" : "photo-in"}`}
      onLoad={(event) => {
        setState("done");
        onLoad?.(event);
      }}
      onError={(event) => {
        // Stop the shimmer; the caller decides what a broken picture shows.
        setState("done");
        onError?.(event);
      }}
      {...props}
    />
  );
}
