/**
 * Site footer (D-028; restyled in D-033, D-034, D-067 and D-069).
 *
 * D-069: black and white like Fiverr's, instead of a navy band: five
 * columns with bold, slightly larger titles and plain links underneath,
 * then a thin bar with the logo and the small print. Every link goes to a
 * page that exists: no dead links (playbook §14 "buttons that do
 * nothing").
 */
import Link from "next/link";

import { serverGet } from "@/lib/server-api";
import type { Category } from "@/lib/types";

import { Container } from "./ui";
import { Logo } from "./Logo";

type Column = { title: string; links: readonly (readonly [string, string])[] };

const COLUMNS: readonly Column[] = [
  {
    title: "For clients",
    links: [
      ["Find creators", "/creators"],
      ["Who's free", "/available"],
      ["Ask for prices", "/quotes/new"],
      ["Compare creators", "/compare"],
      ["Top rated", "/creators?ordering=rating"],
      ["How booking works", "/#how-it-works"],
    ],
  },
  {
    title: "For creators",
    links: [
      ["List your work", "/register?role=creator"],
      ["Register a studio", "/register?role=studio"],
      ["Join as an influencer", "/register?role=influencer"],
      ["My studio", "/dashboard"],
      ["Bookings", "/bookings"],
      ["Business insights", "/insights"],
    ],
  },
  {
    title: "For businesses",
    links: [
      ["Hire influencers", "/influencers"],
      ["Product photography", "/creators?category=product"],
      ["Corporate events", "/creators?category=corporate"],
      ["Content creators and influencers", "/creators?service=content"],
      ["Hire a team for a project", "/projects"],
      ["Verified studios", "/creators?kind=studio&verified=true"],
    ],
  },
  {
    title: "PhotoSathi",
    links: [
      ["Create an account", "/register"],
      ["Log in", "/login"],
      ["Messages", "/messages"],
      ["Saved creators", "/saved"],
      ["Price requests", "/quotes"],
    ],
  },
];

export async function SiteFooter() {
  const categories = (await serverGet<Category[]>("/api/v1/categories/")) ?? [];
  const columns: Column[] = [
    {
      title: "Shoot types",
      links: categories.slice(0, 8).map((c) => [c.name, `/creators?category=${c.slug}`] as const),
    },
    ...COLUMNS,
  ];

  return (
    <footer className="mt-16 border-t border-line bg-surface text-ink">
      {/* Columns as wide as their links and spread evenly, so the first
          and last sit the same distance from the edges (D-074). */}
      <Container
        wide
        className="grid gap-x-8 gap-y-10 py-12 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-[repeat(5,auto)] lg:justify-between"
      >
        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="text-[16px] leading-6 font-bold">{column.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {column.links.map(([label, href]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="link-draw text-[14px] leading-5 text-muted hover:text-ink"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>
      {/* Same space above and below. Below wide screens the items stack and
          keep room at the end, so the floating chat button (D-036) never
          covers them. */}
      <div className="border-t border-line">
        <Container
          wide
          className="flex flex-col items-center gap-x-8 gap-y-3 py-5 pb-20 text-center text-[13px] leading-5 text-muted lg:flex-row lg:justify-center lg:gap-x-10 lg:pb-5"
        >
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="PhotoSathi home">
              <Logo />
            </Link>
            <span>© 2026 PhotoSathi</span>
          </div>
          <span>Prices in NPR · Reviews only from completed bookings</span>
        </Container>
      </div>
    </footer>
  );
}
