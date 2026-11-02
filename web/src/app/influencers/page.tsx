/**
 * Influencers (D-070): the page for businesses that want social media
 * content (restaurants, hotels, shops, brands) and for creators who make
 * it. It shows the two ways to hire (a creator filming on their own phone,
 * or a creator together with a photographer or studio through a project),
 * the niches to browse, and the best-rated influencers.
 *
 * Rendered on the server from the public API, like the home page.
 */
import { ArrowRight, Clapperboard, Smartphone, Sparkles, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { CreatorCard } from "@/components/CreatorCard";
import { Reveal } from "@/components/Reveal";
import { Ribbons } from "@/components/Ribbons";
import { ButtonLink, Container } from "@/components/ui";
import { serverGet } from "@/lib/server-api";
import type { Choices, CreatorProfile, Paginated } from "@/lib/types";

export const metadata: Metadata = {
  title: "Hire influencers and content creators",
  description:
    "Food vloggers, reviewers, travel and lifestyle creators in Nepal who make social media content for restaurants, hotels, shops and brands.",
};

export default async function InfluencersPage() {
  const [top, choices] = await Promise.all([
    serverGet<Paginated<CreatorProfile>>("/api/v1/creators/?service=content&ordering=rating"),
    serverGet<Choices>("/api/v1/choices/"),
  ]);
  const influencers = top?.results ?? [];
  const niches = choices?.niches ?? [];

  return (
    <>
      <section className="border-b border-line bg-sunken/50">
        <Container className="grid items-end gap-8 py-16 md:grid-cols-[1.4fr_1fr] md:py-20">
          <div>
            <p className="type-eyebrow mb-4 text-brand-text">Influencers and content creators</p>
            <h1 className="type-display max-w-3xl">
              Content that sells, made by <em className="type-accent">Nepal&apos;s creators</em>.
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-7 text-muted italic">
              Food vloggers, reviewers, travel and lifestyle creators who post for restaurants,
              hotels, shops and brands, on their own pages and yours.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <ButtonLink href="/creators?kind=influencer&ordering=rating" size="lg" icon={Store}>
              Find an influencer
            </ButtonLink>
            <ButtonLink
              href="/register?role=influencer"
              size="lg"
              variant="secondary"
              icon={Sparkles}
            >
              Join as an influencer
            </ButtonLink>
          </div>
        </Container>
      </section>

      <Container className="py-14">
        <Reveal>
          <h2 className="type-h2">Two ways to hire</h2>
          <p className="type-body mt-1 text-muted">Pick what your campaign needs.</p>
        </Reveal>
        <Reveal className="mt-6 grid gap-5 md:grid-cols-2">
          <div className="card-lift rounded-lg border border-line bg-surface p-7">
            <Smartphone className="h-8 w-8 text-brand-text" aria-hidden />
            <h3 className="type-h3 mt-4">The creator films it on their phone</h3>
            <p className="type-body mt-2 text-muted">
              Quick reels, stories and reviews in the creator&apos;s own style. Book them like any
              creator: send a request with your dates and budget.
            </p>
            <Link
              href="/creators?kind=influencer&ordering=rating"
              className="type-body mt-5 inline-flex items-center gap-1.5 font-semibold text-brand-text hover:underline"
            >
              Browse influencers
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <div className="card-lift rounded-lg border border-line bg-surface p-7">
            <Clapperboard className="h-8 w-8 text-brand-text" aria-hidden />
            <h3 className="type-h3 mt-4">With a photographer or studio</h3>
            <p className="type-body mt-2 text-muted">
              For a polished campaign: start a project, hire an influencer and a photographer,
              cinematographer or studio into it, and plan everything in one group chat.
            </p>
            <Link
              href="/projects"
              className="type-body mt-5 inline-flex items-center gap-1.5 font-semibold text-brand-text hover:underline"
            >
              Start a project
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </Reveal>
      </Container>

      {niches.length > 0 && (
        <Container className="pb-14">
          <Reveal>
            <h2 className="type-h2">Browse by niche</h2>
          </Reveal>
          <Reveal as="ul" className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {niches.map((niche) => (
              <li key={niche.value}>
                <Link
                  href={`/creators?kind=influencer&niche=${niche.value}`}
                  className="card-lift flex items-center justify-between rounded-md border border-line bg-surface px-5 py-4 hover:shadow-md"
                >
                  <span className="type-body font-semibold">{niche.label}</span>
                  <ArrowRight className="h-4 w-4 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </Reveal>
        </Container>
      )}

      <section className="relative isolate overflow-hidden">
        <Ribbons />
        <Container className="pb-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 className="type-h2">Top-rated influencers</h2>
            <Link
              href="/creators?kind=influencer&ordering=rating"
              className="type-body-sm flex items-center gap-1 font-semibold text-brand-text hover:underline"
            >
              See all
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          {influencers.length > 0 ? (
            <Reveal className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {influencers.slice(0, 6).map((creator) => (
                <CreatorCard key={creator.id} creator={creator} />
              ))}
            </Reveal>
          ) : (
            <p className="type-body text-muted">
              No influencers are listed yet. If you create content,{" "}
              <Link
                href="/register?role=influencer"
                className="font-semibold text-brand-text underline"
              >
                be the first
              </Link>
              .
            </p>
          )}
        </Container>
      </section>
    </>
  );
}
