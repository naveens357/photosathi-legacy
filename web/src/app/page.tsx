/**
 * Home page: search box, shoot categories and top-rated creators.
 *
 * Rendered on the server so it loads fast and is indexed by search
 * engines (D-004).
 */
import Link from "next/link";

import { CreatorCard } from "@/components/CreatorCard";
import { ButtonLink, Container } from "@/components/ui";
import { serverGet } from "@/lib/server-api";
import type { Category, CreatorProfile, Paginated } from "@/lib/types";

const STEPS = [
  {
    title: "Find",
    text: "Search by shoot type, district, budget in NPR and rating.",
  },
  {
    title: "Message & book",
    text: "Chat with the creator, then send a booking request. They can accept or counter.",
  },
  {
    title: "Get your photos",
    text: "Your creator delivers a Google Drive, Dropbox or OneDrive link on the booking.",
  },
  {
    title: "Review honestly",
    text: "Only clients with a completed booking can review, so every review is real.",
  },
];

export default async function HomePage() {
  const [categories, topRated] = await Promise.all([
    serverGet<Category[]>("/api/v1/categories/"),
    serverGet<Paginated<CreatorProfile>>("/api/v1/creators/?ordering=rating"),
  ]);

  return (
    <>
      <section className="border-b border-line bg-gradient-to-br from-brand-50 via-white to-amber-50">
        <Container className="py-16 sm:py-24">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-brand-600">
            Photographers & cinematographers in Nepal
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-5xl">
            Hire the right creator for your wedding, event or brand.
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">
            Compare portfolios and NPR prices, message creators directly, and trust reviews that
            only come from real, completed bookings.
          </p>
          <form action="/creators" className="mt-8 flex max-w-2xl flex-col gap-2 sm:flex-row">
            <input
              name="q"
              placeholder="Try “wedding Pokhara” or “product video”"
              className="flex-1 rounded-xl border border-line bg-white px-4 py-3 text-base shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
            <button className="rounded-xl bg-brand-500 px-6 py-3 font-semibold text-white hover:bg-brand-600">
              Search
            </button>
          </form>
          {categories && (
            <div className="mt-6 flex flex-wrap gap-2">
              {categories.map((category) => (
                <Link
                  key={category.id}
                  href={`/creators?category=${category.slug}`}
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-sm hover:border-brand-500 hover:text-brand-600"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          )}
        </Container>
      </section>

      <Container className="py-12">
        <div className="mb-6 flex items-end justify-between">
          <h2 className="text-2xl font-bold">Top-rated creators</h2>
          <Link href="/creators" className="text-sm font-medium text-brand-600 hover:underline">
            See all
          </Link>
        </div>
        {topRated && topRated.results.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {topRated.results.slice(0, 6).map((creator) => (
              <CreatorCard key={creator.id} creator={creator} />
            ))}
          </div>
        ) : (
          <p className="text-muted">
            No creators yet. Run the demo seed command or sign up as a creator.
          </p>
        )}
      </Container>

      <section className="border-y border-line bg-white">
        <Container className="py-12">
          <h2 className="mb-8 text-2xl font-bold">How PhotoSathi works</h2>
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <span className="mb-3 grid h-9 w-9 place-items-center rounded-full bg-brand-500 font-bold text-white">
                  {index + 1}
                </span>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/creators">Find a creator</ButtonLink>
            <ButtonLink href="/register?role=creator" variant="secondary">
              I&apos;m a creator: list my work
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
