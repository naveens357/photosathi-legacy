"use client";
/**
 * Search in plain words (D-077): "wedding photographer in Pokhara under
 * 1 lakh on 12 Mangsir". The API reads the sentence into the normal
 * search filters, then the search page opens with them set, so every
 * filter stays visible and can be changed by hand. Anything the API
 * can't read becomes an ordinary word search.
 */
import { Search, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { smartSearchHref } from "@/lib/assistant";

export const SMART_EXAMPLE = "Wedding photographer in Pokhara under 1 lakh on 12 Mangsir";

/**
 * @param variant - "hero" for the white box on the home page photo,
 *   "page" for the search page.
 * @param initial - the sentence to show (the search page passes `?ask`).
 * @param projectId - kept on the results when hiring for a project.
 */
export function SmartSearch({
  variant = "page",
  initial = "",
  projectId,
}: {
  variant?: "hero" | "page";
  initial?: string;
  projectId?: string | null;
}) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    setBusy(true);
    router.push(await smartSearchHref(value, projectId));
    setBusy(false);
  }

  const hero = variant === "hero";
  return (
    <form
      role="search"
      onSubmit={submit}
      className={
        hero
          ? "mt-10 flex max-w-xl rounded-md bg-surface p-1.5 shadow-md"
          : "flex rounded-md border border-line bg-surface p-1 focus-within:border-brand"
      }
    >
      <label htmlFor={`smart-search-${variant}`} className="sr-only">
        Describe what you need
      </label>
      <Sparkles className="ml-3 h-5 w-5 shrink-0 self-center text-brand-text" aria-hidden />
      <input
        id={`smart-search-${variant}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={300}
        placeholder={`Try “${SMART_EXAMPLE}”`}
        className={`type-body min-w-0 flex-1 bg-transparent px-3 text-ink placeholder:text-muted focus:outline-none ${hero ? "h-12" : "h-11"}`}
      />
      <button
        disabled={busy}
        aria-busy={busy || undefined}
        className={`type-body flex items-center justify-center gap-2 rounded-sm bg-brand px-5 font-bold text-on-brand transition-colors hover:bg-brand-hover disabled:opacity-70 ${hero ? "h-12" : "h-11"}`}
      >
        <Search className="h-5 w-5" aria-hidden />
        <span className="hidden sm:inline">{busy ? "Reading…" : "Search"}</span>
      </button>
    </form>
  );
}
