/**
 * Site footer (D-028, restyled in D-033 and D-034): a full-width navy band
 * with the brand, link columns grouped by who they're for, and a bottom bar. Every link goes to a page that exists: no dead links
 * (playbook §14 "buttons that do nothing").
 */
import Link from "next/link";

import { serverGet } from "@/lib/server-api";
import type { Category } from "@/lib/types";

import { Container } from "./ui";
import { Logo } from "./Logo";

const COLUMNS = [
  {
    title: "For clients",
    links: [
      ["Find creators", "/creators"],
      ["Photo studios", "/creators?kind=studio"],
      ["Verified creators", "/creators?verified=true"],
      ["Top rated", "/creators?ordering=rating"],
      ["Create an account", "/register"],
    ],
  },
  {
    title: "For creators and studios",
    links: [
      ["List your work", "/register?role=creator"],
      ["Register a studio", "/register?role=studio"],
      ["My studio", "/dashboard"],
      ["Business insights", "/insights"],
      ["Bookings", "/bookings"],
    ],
  },
  {
    title: "PhotoSathi",
    links: [
      ["How booking works", "/#how-it-works"],
      ["Messages", "/messages"],
      ["Log in", "/login"],
    ],
  },
] as const;

export async function SiteFooter() {
  const categories = (await serverGet<Category[]>("/api/v1/categories/")) ?? [];

  // A full-width navy band (D-034), like the dark footer on Upwork.
  return (
    <footer className="mt-16">
      {/* D-067: a compact band with even spacing; links in a smaller size. */}
      <div className="bg-deep text-on-deep">
        <Container className="grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:gap-10">
          <div className="space-y-3">
            <Link href="/" className="inline-block" aria-label="PhotoSathi home">
              <Logo variant="full" onDark className="h-12" />
            </Link>
            <p className="max-w-xs text-[13px] leading-5 text-on-deep-muted">
              Find, compare and hire photographers, cinematographers, creators and studios across
              Nepal.
            </p>
            <Link
              href="/register?role=creator"
              className="inline-flex h-9 items-center rounded-md bg-highlight px-3.5 text-[13px] font-bold text-on-highlight transition-transform duration-150 hover:bg-brand-soft active:scale-[0.97]"
            >
              List your work
            </Link>
          </div>
          {[
            {
              title: "Shoot types",
              links: categories
                .slice(0, 7)
                .map((c) => [c.name, `/creators?category=${c.slug}`] as const),
            },
            ...COLUMNS.slice(0, 2),
          ].map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="text-[11px] leading-4 font-medium tracking-[0.08em] text-on-deep-muted uppercase [font-family:var(--font-mono)]">
                {column.title}
              </h2>
              <ul className="mt-3 space-y-1.5">
                {column.links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="link-draw text-[13px] leading-5 text-on-deep">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </Container>
        <div className="border-t border-on-deep/15">
          {/* Centred, with the same space above and below on wide screens.
              Below that the items stack and keep room at the end, so the
              floating chat button (D-036) never covers them. */}
          <Container className="flex flex-col items-center justify-center gap-x-8 gap-y-1.5 py-4 pb-20 text-center text-[12px] leading-5 text-on-deep-muted lg:flex-row lg:pb-4">
            <span>© 2026 PhotoSathi</span>
            <nav aria-label="More" className="flex flex-wrap justify-center gap-x-5 gap-y-1">
              {COLUMNS[2].links.map(([label, href]) => (
                <Link key={href} href={href} className="link-draw hover:text-on-deep">
                  {label}
                </Link>
              ))}
            </nav>
            <span>Prices in NPR · Reviews only from completed bookings</span>
          </Container>
        </div>
      </div>
    </footer>
  );
}
