/**
 * Home page: what PhotoSathi does, a search box, shoot types and real
 * creator work (D-023, playbook §14: not a generic template landing page).
 *
 * Rendered on the server so it loads fast and is indexed by search
 * engines (D-004).
 */
import { ArrowRight, BadgeCheck, Images, MessageSquare, PackageCheck, Search } from "lucide-react";
import Link from "next/link";

import { CreatorCard } from "@/components/CreatorCard";
import { ButtonLink, Container } from "@/components/ui";
import { mediaUrl } from "@/lib/api";
import { serverGet } from "@/lib/server-api";
import type { Category, CreatorProfile, Paginated } from "@/lib/types";

const STEPS = [
  {
    icon: Search,
    title: "Compare creators",
    text: "Filter by shoot type, district, budget in NPR and rating. Every price says what it covers.",
  },
  {
    icon: MessageSquare,
    title: "Message and request",
    text: "Ask questions in chat, then send a booking request. The creator accepts, declines or suggests a price.",
  },
  {
    icon: PackageCheck,
    title: "Receive your work",
    text: "Your creator shares the finished photos or film as a Google Drive, Dropbox or OneDrive link on the booking.",
  },
  {
    icon: BadgeCheck,
    title: "Review honestly",
    text: "Only clients with a completed booking can leave a review, and every review explains its rating.",
  },
];

export default async function HomePage() {
  const [categories, topRated] = await Promise.all([
    serverGet<Category[]>("/api/v1/categories/"),
    serverGet<Paginated<CreatorProfile>>("/api/v1/creators/?ordering=rating"),
  ]);
  const creators = topRated?.results ?? [];
  const covers = creators.filter((creator) => creator.cover_thumbnail).slice(0, 3);

  return (
    <>
      <section className="border-b border-line bg-surface">
        <Container className="grid items-center gap-10 py-12 md:py-16 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="type-body-sm font-semibold text-brand-text">
              Photographers and cinematographers in Nepal
            </p>
            <h1 className="type-display mt-3 max-w-xl">
              Hire the right creator for your wedding, event or brand.
            </h1>
            <p className="type-body-lg prose-width mt-4 text-muted">
              Compare portfolios and NPR prices, message creators directly, and read reviews that
              only come from real, completed bookings.
            </p>
            <form
              action="/creators"
              role="search"
              className="mt-8 flex max-w-xl flex-col gap-2 sm:flex-row"
            >
              <label htmlFor="home-search" className="sr-only">
                Search creators
              </label>
              <input
                id="home-search"
                name="q"
                placeholder="Try “wedding Pokhara” or “product photos”"
                className="type-body h-12 flex-1 rounded-sm border border-line-strong bg-surface px-4 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
              <button className="type-body flex h-12 items-center justify-center gap-2 rounded-sm bg-brand px-6 font-semibold text-on-brand hover:bg-brand-hover">
                <Search className="h-5 w-5" aria-hidden />
                Search
              </button>
            </form>
          </div>

          {covers.length > 0 && (
            <div className="grid grid-cols-2 gap-3" aria-label="Recent portfolio work">
              {covers.map((creator, index) => (
                <Link
                  key={creator.id}
                  href={`/creators/${creator.id}`}
                  className={`group relative overflow-hidden rounded-md bg-sunken ${
                    index === 0 ? "row-span-2" : ""
                  }`}
                >
                  <img
                    src={mediaUrl(creator.cover_thumbnail) ?? ""}
                    alt={`Portfolio work by ${creator.display_name}`}
                    className="h-full min-h-32 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                  <span className="type-body-sm absolute bottom-2 left-2 rounded-sm bg-surface/90 px-2 py-0.5 font-medium">
                    {creator.display_name}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Container>
      </section>

      {categories && categories.length > 0 && (
        <Container className="pt-10">
          <h2 className="type-h3">Browse by shoot type</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  href={`/creators?category=${category.slug}`}
                  className="type-body-sm inline-flex h-10 items-center rounded-full border border-line bg-surface px-4 font-medium hover:border-brand hover:text-brand-text"
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      )}

      <Container className="py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="type-h2">Top-rated creators</h2>
          <Link
            href="/creators?ordering=rating"
            className="type-body-sm flex items-center gap-1 font-semibold text-brand-text hover:underline"
          >
            See all creators
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        {creators.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {creators.slice(0, 6).map((creator) => (
              <CreatorCard key={creator.id} creator={creator} />
            ))}
          </div>
        ) : (
          <p className="type-body text-muted">
            No creators are listed yet. If you&apos;re a photographer or cinematographer, you can be
            the first.
          </p>
        )}
      </Container>

      <section className="border-y border-line bg-surface">
        <Container className="py-12">
          <h2 className="type-h2">How booking works</h2>
          <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, index) => (
              <li key={title}>
                <span className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-soft text-brand-text">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="type-body-sm font-semibold text-muted">Step {index + 1}</span>
                </span>
                <h3 className="type-h4 mt-3">{title}</h3>
                <p className="type-body mt-1 text-muted">{text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/creators" size="lg" icon={Search}>
              Find a creator
            </ButtonLink>
            <ButtonLink href="/register?role=creator" size="lg" variant="secondary" icon={Images}>
              List your work as a creator
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
