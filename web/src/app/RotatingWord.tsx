"use client";
/**
 * The changing word in the home page headline (D-067): "Find the
 * photographer / cinematographer / creator / influencer your story
 * deserves". PhotoSathi serves all of these, and businesses as well as
 * families, so one fixed word told only part of the story.
 *
 * The word ends its line (the headline breaks after it), so a longer or
 * shorter word never pushes the rest of the sentence around; each new
 * word rises into place out of a soft blur. Screen readers hear the whole
 * sentence once (the heading's sr-only text); this moving part is hidden
 * from them. With reduced motion the first word simply stays.
 */
import { useEffect, useState } from "react";

const HOLD_MS = 2600;

export function RotatingWord({ words }: { words: string[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % words.length), HOLD_MS);
    return () => clearInterval(timer);
  }, [words.length]);

  return (
    <span aria-hidden key={words[index]} className="rotating-word inline-block whitespace-nowrap">
      {words[index]}
    </span>
  );
}
