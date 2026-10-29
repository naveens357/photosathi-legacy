/**
 * Site footer (D-028, restyled in D-033 and D-034): a full-width navy band
 * with the brand, link columns grouped by who they're for, and a bottom bar. Every link goes to a page that exists: no dead links
 * (playbook §14 "buttons that do nothing").
 */
import { Camera } from "lucide-react";
import Link from "next/link";

import { serverGet } from "@/lib/server-api";
import type { Category } from "@/lib/types";

import { Container } from "./ui";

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
    <footer className="mt-20">
      <div className="bg-deep text-on-deep">
        <Container className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="space-y-4">
            <Link href="/" className="flex items-center gap-2" aria-label="PhotoSathi home">
              <span className="grid h-9 w-9 place-items-center rounded-md bg-highlight text-on-highlight">
                <Camera className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <span className="font-display text-xl font-semibold tracking-[-0.03em]">
                PhotoSathi
              </span>
            </Link>
            <p className="type-body max-w-xs text-on-deep-muted">
              Find, compare and hire photographers, cinematographers and studios across Nepal.
            </p>
            <Link
              href="/register?role=creator"
              className="type-body inline-flex h-11 items-center rounded-md bg-highlight px-4 font-bold text-on-highlight hover:bg-brand-soft"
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
              <h2 className="type-eyebrow text-on-deep-muted">{column.title}</h2>
              <ul className="mt-4 space-y-2.5">
                {column.links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="type-body-sm text-on-deep hover:underline">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </Container>
        <div className="border-t border-on-deep/15">
          {/* Extra room at the end so the floating chat button (D-036) never
              covers these links. */}
          <Container className="type-body-sm flex flex-wrap items-center justify-between gap-3 pt-5 pb-24 text-on-deep-muted sm:pr-24 sm:pb-5 lg:pr-28">
            <span>© 2026 PhotoSathi · Final Year Project prototype</span>
            <nav aria-label="More" className="flex flex-wrap gap-x-5 gap-y-1">
              {COLUMNS[2].links.map(([label, href]) => (
                <Link key={href} href={href} className="hover:text-on-deep hover:underline">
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
