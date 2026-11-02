"use client";
/**
 * The sign-up invitation a first-time visitor sees (D-069), in the style
 * of the large marketplaces: a real portfolio photo with what PhotoSathi
 * offers on one side, and the ways to create an account on the other.
 *
 * It appears once per browser, a moment after the first page loads, and
 * never to someone signed in or already on a sign-in page. The close
 * button, Escape, or a click anywhere outside the box dismisses it, and
 * it stays dismissed (remembered in this browser only; if storage is
 * blocked it simply may show again next visit).
 */
import { Check, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { api, mediaUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";

import { GoogleSignIn } from "./GoogleSignIn";

const SEEN_KEY = "photosathi:welcome-seen";
const DELAY_MS = 1500;
// Pages where an invitation to sign up would only get in the way.
const SKIP = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

const POINTS = [
  "Photographers, cinematographers, creators and studios",
  "Prices in NPR and reviews only from completed bookings",
  "Book one day or a whole wedding week",
];

function alreadySeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function WelcomeModal() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (loading || user || SKIP.some((p) => pathname.startsWith(p)) || alreadySeen()) return;
    // A pending request must not open the popup after the visitor moved to
    // a sign-in page or signed in meanwhile.
    let cancelled = false;
    const timer = setTimeout(() => {
      // A real photo from a creator's portfolio for the left panel.
      api<{ slug: string; hero_image: string | null; cover_image: string | null }[]>(
        "/api/v1/categories/showcase/",
      )
        .then((list) => {
          // A wedding photo if there is one: the most common reason to visit.
          const pick =
            list.find((c) => c.slug === "wedding" && (c.hero_image || c.cover_image)) ??
            list.find((c) => c.hero_image || c.cover_image);
          if (!cancelled) setPhoto(mediaUrl(pick?.hero_image ?? pick?.cover_image ?? null));
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setOpen(true);
        });
    }, DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [loading, user, pathname]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Signing in from the popup (or anywhere) closes it.
  useEffect(() => {
    if (user) setOpen(false);
  }, [user]);

  function dismiss() {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Storage blocked: it may show again next visit, which is harmless.
    }
    setOpen(false);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="welcome-title"
      // Only this dialog's own close/cancel: React passes those events up
      // from the Google role chooser inside it too.
      onClose={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
      onCancel={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
      className="welcome-modal m-auto w-[min(960px,calc(100vw-2rem))] overflow-y-auto rounded-lg bg-surface p-0 text-ink shadow-md backdrop:bg-black/55"
    >
      <div className="grid md:grid-cols-[1fr_1.05fr]">
        <div className="relative hidden min-h-[min(520px,calc(100dvh-4rem))] overflow-hidden bg-deep text-white md:block">
          {photo && (
            <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/25 to-black/10" />
          <div className="relative p-9">
            <p className="font-display text-[40px] leading-[1.02] tracking-tight">
              Your shoot <em className="italic">starts here</em>
            </p>
            <ul className="mt-6 space-y-3">
              {POINTS.map((point) => (
                <li key={point} className="flex gap-2.5 text-[16px] leading-6">
                  <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                  {point}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="relative flex flex-col p-8 sm:p-10">
          <button
            type="button"
            onClick={dismiss}
            className="absolute top-4 right-4 grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden />
            <span className="sr-only">Close</span>
          </button>
          <h2 id="welcome-title" className="text-[28px] leading-9 font-bold">
            Create a new account
          </h2>
          <p className="type-body mt-1">
            Already have an account?{" "}
            <Link href="/login" onClick={dismiss} className="font-semibold underline">
              Log in
            </Link>
          </p>

          <div className="mt-10 space-y-4">
            {/* Mounted only while open: Google's button setup is global, so a
                hidden copy would take over the log-in page's own button. */}
            {open && <GoogleSignIn divider={false} />}
            <p className="type-body text-center text-muted">
              Or{" "}
              <Link href="/register" onClick={dismiss} className="font-semibold text-ink underline">
                sign up using email
              </Link>
            </p>
            <p className="type-body-sm text-center text-muted">
              Photographers and studios:{" "}
              <Link
                href="/register?role=creator"
                onClick={dismiss}
                className="font-semibold text-brand-text underline"
              >
                list your work for free
              </Link>
            </p>
          </div>

          <p className="type-caption mt-auto pt-10 text-muted">
            Sending a booking request is free. PhotoSathi never takes payment for a booking; you
            agree any advance with the creator.
          </p>
        </div>
      </div>
    </dialog>
  );
}
