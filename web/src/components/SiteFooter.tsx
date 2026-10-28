/**
 * Site footer (D-028): columns of links grouped by who they're for, then
 * a bottom bar. Every link goes to a page that exists: no dead links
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

  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <nav aria-labelledby="footer-shoot-types">
          <h2 id="footer-shoot-types" className="type-body font-semibold">
            Shoot types
          </h2>
          <ul className="mt-3 space-y-2">
            {categories.slice(0, 8).map((category) => (
              <li key={category.id}>
                <Link
                  href={`/creators?category=${category.slug}`}
                  className="type-body-sm text-muted hover:text-ink hover:underline"
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="type-body font-semibold">{column.title}</h2>
            <ul className="mt-3 space-y-2">
              {column.links.map(([label, href]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="type-body-sm text-muted hover:text-ink hover:underline"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>
      <div className="border-t border-line">
        <Container className="type-body-sm flex flex-wrap items-center justify-between gap-3 py-5 text-muted">
          <span className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-[4px] bg-brand text-on-brand">
              <Camera className="h-3.5 w-3.5" aria-hidden />
            </span>
            <span className="font-display font-bold text-ink">PhotoSathi</span>
            <span>© 2026 · Final Year Project prototype</span>
          </span>
          <span>Prices in NPR · Reviews only from completed bookings</span>
        </Container>
      </div>
    </footer>
  );
}
