"use client";
/**
 * Compare controls (D-035): the "Compare" toggle on creator cards and
 * profiles, and the bar that appears at the bottom of the screen once a
 * creator is picked. Comparing two side by side is how clients usually
 * choose on marketplaces such as Upwork and Fiverr.
 */
import { Check, GitCompareArrows, Plus, X } from "lucide-react";
import { usePathname } from "next/navigation";

import { type ComparePick, COMPARE_LIMIT, useCompare } from "@/lib/compare";

import { ButtonLink } from "./ui";
import { Photo } from "./Photo";

/** Adds or removes one creator from the comparison. */
export function CompareToggle({
  pick,
  variant = "overlay",
}: {
  pick: ComparePick;
  /** "overlay" sits on a card photo; "inline" is a normal button. */
  variant?: "overlay" | "inline";
}) {
  const { has, toggle } = useCompare();
  const selected = has(pick.id);
  const Icon = selected ? Check : Plus;
  const style =
    variant === "overlay"
      ? `h-9 px-3 shadow-sm ${selected ? "bg-brand text-on-brand" : "bg-surface/95 text-ink hover:bg-surface"}`
      : `h-11 w-full px-4 border ${
          selected
            ? "border-brand bg-brand-soft text-brand-text"
            : "border-brand-text bg-surface text-brand-text hover:bg-brand-soft"
        }`;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => toggle(pick)}
      className={`type-body-sm inline-flex items-center justify-center gap-1.5 rounded-md font-bold transition-colors ${style}`}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {selected ? "Comparing" : "Compare"}
      <span className="sr-only"> {pick.name}</span>
    </button>
  );
}

/** Bottom bar listing the picks, with a button to open the comparison. */
export function CompareBar() {
  const { picks, remove, clear } = useCompare();
  const pathname = usePathname();
  if (picks.length === 0 || pathname.startsWith("/compare")) return null;
  const ready = picks.length === COMPARE_LIMIT;

  return (
    <>
      {/* Keeps the end of the page from hiding under the bar. It follows the
          navy footer, so it shares its colour. */}
      <div className="h-32 bg-deep sm:h-20" aria-hidden />
      <div
        role="region"
        aria-label="Creators to compare"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface shadow-md"
      >
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <GitCompareArrows className="hidden h-5 w-5 text-brand-text sm:block" aria-hidden />
          <ul className="flex w-full min-w-0 gap-2 overflow-x-auto sm:w-auto sm:flex-1 [scrollbar-width:none]">
            {picks.map((pick) => (
              <li
                key={pick.id}
                className="type-body-sm flex h-10 max-w-[160px] shrink-0 items-center gap-2 rounded-md border border-line bg-sunken pl-1 pr-1 sm:max-w-[220px]"
              >
                {pick.cover ? (
                  <Photo
                    src={pick.cover}
                    alt=""
                    className="h-8 w-8 rounded-sm bg-line object-cover"
                    // A remembered photo may have been replaced since; show
                    // the plain tile instead of a broken image.
                    onError={(e) => {
                      e.currentTarget.style.visibility = "hidden";
                    }}
                  />
                ) : (
                  <span className="h-8 w-8 rounded-sm bg-line" aria-hidden />
                )}
                <span className="min-w-0 truncate font-semibold">{pick.name}</span>
                <button
                  type="button"
                  onClick={() => remove(pick.id)}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-sm text-muted hover:bg-line hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden />
                  <span className="sr-only">Remove {pick.name}</span>
                </button>
              </li>
            ))}
            {!ready && (
              <li className="type-body-sm flex h-10 items-center text-muted">
                Pick one more creator to compare.
              </li>
            )}
          </ul>
          <button
            type="button"
            onClick={clear}
            className="type-body-sm ml-auto h-10 rounded-md px-3 font-semibold text-muted hover:bg-sunken hover:text-ink sm:ml-0"
          >
            Clear
          </button>
          {ready ? (
            <ButtonLink href={`/compare?ids=${picks.map((p) => p.id).join(",")}`}>
              Compare now
            </ButtonLink>
          ) : (
            <span
              className="type-body inline-flex h-11 cursor-not-allowed items-center rounded-md bg-neutral-button px-4 font-bold text-muted"
              aria-disabled="true"
            >
              Compare now
            </span>
          )}
        </div>
      </div>
    </>
  );
}
