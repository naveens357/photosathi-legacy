/**
 * Home page (D-028): a media-led hero with search and quick shoot-type
 * links, popular shoot types as image tiles, how booking works, videos
 * from creators' portfolios, top-rated creators, and a call to creators
 * and studios.
 *
 * The section order and media-first hero follow common marketplace
 * landing pages; all images and videos are real work from PhotoSathi
 * creators, and every number shown is counted from the database (no
 * invented "trusted by" claims, playbook §13).
 *
 * Rendered on the server so it loads fast and is indexed by search
 * engines (D-004).
 */
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Images,
  MessageSquare,
  PackageCheck,
  Search,
} from "lucide-react";
import Link from "next/link";

import { CreatorCard } from "@/components/CreatorCard";
import { ButtonLink, Container } from "@/components/ui";
import { mediaUrl } from "@/lib/api";
import { serverGet } from "@/lib/server-api";
import type { CreatorProfile, Paginated } from "@/lib/types";

import { HeroMedia } from "./HeroMedia";
import { type ShowcaseCategory, ShootTypeCarousel } from "./ShootTypeCarousel";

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
    title: "Track and receive",
    text: "Follow deliverables and payments on the booking. Finished files arrive as a Drive, Dropbox or OneDrive link.",
  },
  {
    icon: BadgeCheck,
    title: "Review honestly",
    text: "Only clients with a completed booking can review, and every review explains its rating.",
  },
];

/** "1 studio" / "3 studios". */
function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

interface FeaturedVideo {
  id: number;
  title: string;
  embed_url: string;
  creator_id: number;
  creator_name: string;
}

export default async function HomePage() {
  const [showcase, topRated, studios, videos] = await Promise.all([
    serverGet<ShowcaseCategory[]>("/api/v1/categories/showcase/"),
    serverGet<Paginated<CreatorProfile>>("/api/v1/creators/?ordering=rating"),
    serverGet<Paginated<CreatorProfile>>("/api/v1/creators/?kind=studio"),
    serverGet<FeaturedVideo[]>("/api/v1/videos/featured/"),
  ]);
  const categories = showcase ?? [];
  const creators = topRated?.results ?? [];

  // Hero background: a signature shot first (D-048), then full-size work
  // from the shoot-type covers, credited.
  // Several shoot types can share a cover photo, so keep each photo once.
  const heroImages = [
    { src: "/hero.webp", credit: "a PhotoSathi photographer (Himalaya trek)" },
    ...categories
      .filter(
        (category, index) =>
          category.cover_image &&
          categories.findIndex((other) => other.cover_image === category.cover_image) === index,
      )
      .slice(0, 5)
      .map((category) => ({
        src: mediaUrl(category.cover_image) ?? "",
        credit: `a PhotoSathi creator (${category.name})`,
      })),
  ];
  const quickLinks = categories.filter((c) => c.creator_count > 0).slice(0, 4);

  return (
    <>
      <section className="relative isolate overflow-hidden" aria-labelledby="hero-heading">
        <HeroMedia images={heroImages} />
        <Container className="relative py-24 md:py-32">
          <p className="type-eyebrow mb-5 text-white/85">
            Photographers · Cinematographers · Studios
          </p>
          <h1 id="hero-heading" className="type-display max-w-3xl text-white">
            Find the photographer your day deserves.
          </h1>
          <p className="type-body-lg mt-4 max-w-xl text-white/90">
            Compare portfolios and NPR prices from creators and studios across Nepal, message them
            directly, and read reviews that only come from completed bookings.
          </p>
          <form
            action="/creators"
            role="search"
            className="mt-10 flex max-w-xl rounded-md bg-surface p-1.5 shadow-md"
          >
            <label htmlFor="home-search" className="sr-only">
              Search creators
            </label>
            <input
              id="home-search"
              name="q"
              placeholder="Try “wedding Pokhara” or “product photos”"
              className="type-body h-12 min-w-0 flex-1 rounded-sm bg-transparent px-3 text-ink placeholder:text-muted focus:outline-none"
            />
            <button className="type-body flex h-12 items-center justify-center gap-2 rounded-sm bg-brand px-5 font-bold text-on-brand transition-colors hover:bg-brand-hover">
              <Search className="h-5 w-5" aria-hidden />
              <span className="hidden sm:inline">Search</span>
            </button>
          </form>
          {quickLinks.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2" aria-label="Popular shoot types">
              {quickLinks.map((category) => (
                <li key={category.id}>
                  <Link
                    href={`/creators?category=${category.slug}`}
                    className="type-body-sm inline-flex h-10 items-center gap-1.5 rounded-full border border-white/50 px-4 font-semibold text-white backdrop-blur-sm transition-colors hover:border-white hover:bg-white/15"
                  >
                    {category.name}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="type-body-sm mt-10 text-white/85">
            {plural(topRated?.count ?? 0, "creator")} · {plural(studios?.count ?? 0, "studio")} ·{" "}
            {plural(categories.length, "shoot type")} · prices in NPR
          </p>
        </Container>
      </section>

      {categories.length > 0 && (
        <Container className="pt-14">
          <p className="type-eyebrow mb-2 text-brand-text">Browse</p>
          <h2 className="type-h2">Popular shoot types</h2>
          <p className="type-body mt-1 text-muted">Real work from PhotoSathi creators.</p>
          <div className="mt-6">
            <ShootTypeCarousel categories={categories} />
          </div>
        </Container>
      )}

      <section id="how-it-works" className="mt-14 bg-sunken">
        <Container className="py-14">
          <p className="type-eyebrow mb-2 text-brand-text">How it works</p>
          <h2 className="type-h2">Booking, start to finish</h2>
          <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, index) => (
              <li key={title}>
                <span className="flex items-center gap-3">
                  <span className="grid h-12 w-12 place-items-center rounded-md bg-surface text-brand-text shadow-sm">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <span className="type-body-sm font-semibold text-muted">Step {index + 1}</span>
                </span>
                <h3 className="type-h4 mt-3">{title}</h3>
                <p className="type-body mt-1 text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {videos && videos.length > 0 && (
        <Container className="pt-14">
          <p className="type-eyebrow mb-2 text-brand-text">Showreels</p>
          <h2 className="type-h2">Watch the work</h2>
          <p className="type-body mt-1 text-muted">Recent films from creators&apos; portfolios.</p>
          <ul className="mt-6 grid gap-5 md:grid-cols-2">
            {videos.slice(0, 2).map((video) => (
              <li key={video.id} className="space-y-2">
                <div className="overflow-hidden rounded-md bg-black">
                  <iframe
                    src={video.embed_url}
                    title={`${video.title} by ${video.creator_name}`}
                    className="aspect-video w-full"
                    allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    loading="lazy"
                  />
                </div>
                <p className="type-body-sm text-muted">
                  {video.title} ·{" "}
                  <Link
                    href={`/creators/${video.creator_id}`}
                    className="font-semibold text-brand-text hover:underline"
                  >
                    {video.creator_name}
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        </Container>
      )}

      <Container className="py-14">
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

      <section className="px-3 sm:px-4">
        <Container className="grid items-center gap-8 rounded-lg bg-deep px-6 py-16 text-on-deep sm:px-10 md:grid-cols-[1.2fr_1fr] lg:px-14">
          <div>
            <p className="type-eyebrow mb-3 text-on-deep-muted">For creators and studios</p>
            <h2 className="type-h1">Grow your photography business</h2>
            <p className="type-body-lg mt-4 text-on-deep-muted">
              Freelancers and studios get a portfolio page, booking requests, payment records,
              deliverable tracking and insights into their earnings. Studios can list their team and
              hire freelancers for big jobs.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <ButtonLink href="/register?role=creator" size="lg" variant="bright" icon={Images}>
              List your work
            </ButtonLink>
            <ButtonLink
              href="/register?role=studio"
              size="lg"
              variant="outlineLight"
              icon={Building2}
            >
              Register a studio
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
