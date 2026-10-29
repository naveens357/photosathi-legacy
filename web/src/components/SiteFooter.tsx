/**
 * Site footer (D-028, restyled in D-033): a dark rounded panel with the
 * brand, link columns grouped by who they're for, and a bottom bar. Every link goes to a page that exists: no dead links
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

  // A dark rounded panel inset from the page edges (D-033), the footer
  // style used by Upwork and Lifted.
  return (
    <footer className="mt-20 px-3 pb-3 sm:px-4 sm:pb-4">
      <div className="rounded-lg bg-deep text-on-deep">
        <Container className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="space-y-4">
            <Link href="/" className="flex items-center gap-2" aria-label="PhotoSathi home">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-highlight text-on-highlight">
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
              className="type-body-sm inline-flex h-11 items-center rounded-full bg-highlight px-5 font-semibold text-on-highlight hover:brightness-95"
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
          <Container className="type-body-sm flex flex-wrap items-center justify-between gap-3 py-5 text-on-deep-muted">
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
