"use client";
/**
 * Heart button that saves a creator to the shortlist (D-038). Signed-out
 * visitors are sent to log in first and come back to the same page.
 */
import { Heart } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import { useAuth } from "@/lib/auth";
import { useFavourites } from "@/lib/favourites";

export function FavouriteToggle({
  creatorId,
  name,
  variant = "overlay",
}: {
  creatorId: number;
  name: string;
  /** "overlay" is a round button on a photo; "inline" a full-width button. */
  variant?: "overlay" | "inline";
}) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { saved, toggle } = useFavourites(user?.id ?? null);
  const isSaved = saved.has(creatorId);

  function onClick() {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    toggle(creatorId);
  }

  const heart = (
    <Heart
      className={`h-4 w-4 ${isSaved ? "fill-danger-text text-danger-text" : ""}`}
      aria-hidden
    />
  );

  if (variant === "inline") {
    return (
      <button
        type="button"
        aria-pressed={isSaved}
        onClick={onClick}
        className="type-body-sm inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-md border border-line-strong bg-surface font-bold text-ink hover:bg-sunken"
      >
        {heart}
        {isSaved ? "Saved" : "Save"}
        <span className="sr-only"> {name}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={isSaved}
      onClick={onClick}
      className="grid h-9 w-9 place-items-center rounded-full bg-surface/95 text-ink shadow-sm hover:bg-surface"
    >
      {heart}
      <span className="sr-only">
        {isSaved ? "Remove" : "Save"} {name}
        {isSaved ? " from saved" : ""}
      </span>
    </button>
  );
}
