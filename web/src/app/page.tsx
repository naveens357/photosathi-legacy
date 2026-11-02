/**
 * Home page (D-028): a media-led hero with search and quick shoot-type
 * links, popular shoot types as image tiles, how booking works told as a
 * short 3D story (D-055), videos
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
import { ArrowRight, Building2, ChevronRight, Heart, Images, Search } from "lucide-react";
import Link from "next/link";

import { CreatorCard } from "@/components/CreatorCard";
import { Reveal } from "@/components/Reveal";
import { Ribbons } from "@/components/Ribbons";
import { ButtonLink, Container } from "@/components/ui";
import { mediaUrl } from "@/lib/api";
import { serverGet } from "@/lib/server-api";
import type { CreatorProfile, Paginated } from "@/lib/types";

import { HeroMedia } from "./HeroMedia";
import { HowItWorks } from "./HowItWorks";
import { RotatingWord } from "./RotatingWord";
import { type ShowcaseCategory, ShootTypeCarousel } from "./ShootTypeCarousel";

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
  const [showcase, topRated, studios, videos, weddingTop] = await Promise.all([
    serverGet<ShowcaseCategory[]>("/api/v1/categories/showcase/"),
    serverGet<Paginated<CreatorProfile>>("/api/v1/creators/?ordering=rating"),
    serverGet<Paginated<CreatorProfile>>("/api/v1/creators/?kind=studio"),
    serverGet<FeaturedVideo[]>("/api/v1/videos/featured/"),
    // D-075: only creators with wedding, pre-wedding or engagement photos,
    // each shown with one of those couple photos.
    serverGet<Paginated<CreatorProfile>>(
      "/api/v1/creators/?work_in=wedding,pre-wedding,engagement&ordering=rating",
    ),
  ]);
  const categories = showcase ?? [];
  // D-069: the wedding section shows the three best-rated wedding creators;
  // "Top-rated creators" then skips them, so no card (or photo) repeats.
  const weddingCreators = (weddingTop?.results ?? []).slice(0, 3);
  const weddingIds = new Set(weddingCreators.map((c) => c.id));
  const others = (topRated?.results ?? []).filter((c) => !weddingIds.has(c.id));
  // With only a few creators, all of them may be wedding creators; then
  // show them again rather than "No creators are listed yet".
  const creators = others.length ? others : (topRated?.results ?? []);

  // D-058: every place on this page shows a different photo. Tiles use
  // each shoot type's first photo, the hero its second, the story scenes
  // its third, and creator cards each creator's newest.
  // Hero background: a signature shot first (D-048), then full-size work.
  const heroImages = [
    { src: "/hero.webp", credit: "a PhotoSathi photographer (Himalaya trek)" },
    ...categories
      .filter((category) => category.hero_image)
      .slice(0, 5)
      .map((category) => ({
        src: mediaUrl(category.hero_image) ?? "",
        credit: `a PhotoSathi creator (${category.name})`,
        focus: category.hero_focus,
      })),
  ];
  const storyPhotos = [
    ...new Set(categories.map((c) => mediaUrl(c.story)).filter((src): src is string => !!src)),
  ];
  // D-075: where each story photo's subject is, by address.
  const storyFocus = Object.fromEntries(
    categories.filter((c) => c.story).map((c) => [mediaUrl(c.story) ?? "", c.story_focus] as const),
  );
  const quickLinks = categories.filter((c) => c.creator_count > 0).slice(0, 4);

  return (
    <>
      <section className="relative isolate overflow-hidden" aria-labelledby="hero-heading">
        <HeroMedia images={heroImages} />
        <Container className="relative py-24 md:py-32">
          <p className="type-eyebrow mb-5 text-white/85">
            Photographers · Cinematographers · Creators · Studios
          </p>
          {/* D-067: the word changes (photographer, cinematographer, creator,
              influencer); "your story" fits brands as well as weddings. */}
          <h1 id="hero-heading" className="type-display max-w-4xl text-white">
            <span className="sr-only">
              Find the photographer, cinematographer, creator or influencer your story deserves.
            </span>
            <span aria-hidden>
              Find the{" "}
              <RotatingWord words={["photographer", "cinematographer", "creator", "influencer"]} />
              <br /> your story <em className="type-accent">deserves</em>.
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-[17px] leading-7 text-white/85 italic">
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
            {plural(categories.length, "shoot type")}
          </p>
        </Container>
      </section>

      {categories.length > 0 && (
        <Container className="pt-14">
          <Reveal>
            <p className="type-eyebrow mb-2 text-brand-text">Browse</p>
            <h2 className="type-h2">Popular shoot types</h2>
            <p className="type-body mt-1 text-muted">Real work from PhotoSathi creators.</p>
            <div className="mt-6">
              <ShootTypeCarousel categories={categories} />
            </div>
          </Reveal>
        </Container>
      )}

      {/* D-069: a slim banner for businesses, after the shoot types. */}
      <Container className="pt-10">
        <Reveal>
          <Link
            href="/projects"
            className="promo-band group flex flex-col gap-3 rounded-lg px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-10"
          >
            <span className="text-[19px] leading-7 font-medium text-ink sm:text-[21px]">
              Hire a whole crew for your brand shoot with one brief.
            </span>
            <span className="type-body-sm flex shrink-0 items-center gap-1 font-semibold text-ink">
              <span className="underline underline-offset-4">Start a project</span>
              <ChevronRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden
              />
            </span>
          </Link>
        </Reveal>
      </Container>

      <HowItWorks photos={storyPhotos} focus={storyFocus} />

      {/* D-069: weddings, the biggest reason people in Nepal hire a photographer. */}
      {weddingCreators.length > 0 && (
        <section className="px-3 pt-14 sm:px-4" aria-labelledby="wedding-heading">
          <Container className="wedding-band rounded-lg px-6 py-12 sm:px-10 lg:px-14">
            <Reveal className="grid items-end gap-6 md:grid-cols-[1.3fr_1fr]">
              <div>
                <p className="type-eyebrow mb-3 text-brand-text">Weddings</p>
                <h2 id="wedding-heading" className="type-h1">
                  Looking for someone to capture your <em className="type-accent">big day</em>?
                </h2>
                <p className="type-body-lg mt-3 max-w-xl text-muted">
                  From mehendi to bidaai, find wedding photographers, cinematographers and studios
                  who have done it before, rated by couples who booked them.
                </p>
              </div>
              <div className="md:text-right">
                <ButtonLink
                  href="/creators?category=wedding&ordering=rating"
                  size="lg"
                  icon={Heart}
                >
                  Browse wedding creators and studios
                </ButtonLink>
              </div>
            </Reveal>
            <Reveal className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {weddingCreators.map((creator) => (
                <CreatorCard key={creator.id} creator={creator} />
              ))}
            </Reveal>
          </Container>
        </section>
      )}

      {videos && videos.length > 0 && (
        <Container className="pt-14">
          <Reveal>
            <p className="type-eyebrow mb-2 text-brand-text">Showreels</p>
            <h2 className="type-h2">Watch the work</h2>
            <p className="type-body mt-1 text-muted">
              Recent films from creators&apos; portfolios.
            </p>
          </Reveal>
          <Reveal as="ul" className="mt-6 grid gap-5 md:grid-cols-2">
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
          </Reveal>
        </Container>
      )}

      {/* D-074: ribbons sweep behind the cards, as on Upwork. */}
      <section className="relative isolate overflow-hidden">
        <Ribbons />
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
            <Reveal className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {creators.slice(0, 6).map((creator) => (
                <CreatorCard key={creator.id} creator={creator} />
              ))}
            </Reveal>
          ) : (
            <p className="type-body text-muted">
              No creators are listed yet. If you&apos;re a photographer or cinematographer, you can
              be the first.
            </p>
          )}
        </Container>
      </section>

      <section className="px-3 sm:px-4">
        <Container className="grid items-center gap-8 rounded-lg bg-deep px-6 py-16 text-on-deep sm:px-10 md:grid-cols-[1.2fr_1fr] lg:px-14">
          <div>
            <p className="type-eyebrow mb-3 text-on-deep-muted">For creators and studios</p>
            <h2 className="type-h1">Grow your business</h2>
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
