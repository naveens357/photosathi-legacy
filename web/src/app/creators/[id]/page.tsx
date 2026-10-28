/**
 * Public creator profile: who they are, packages in NPR, portfolio,
 * reviews, and the Message / Book / Report actions.
 *
 * Rendered on the server so profiles are indexed by search engines (D-004);
 * the interactive parts are client components.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Badge, Card, Container, Stars, VerifiedBadge } from "@/components/ui";
import { formatDate, formatNPR, initials, RATE_LABEL } from "@/lib/format";
import { serverGet } from "@/lib/server-api";
import type { Choices, CreatorDetail, Paginated, Review } from "@/lib/types";

import { CreatorActions, ReportReview } from "./CreatorActions";
import { Portfolio } from "./Portfolio";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const creator = await serverGet<CreatorDetail>(`/api/v1/creators/${id}/`);
  if (!creator) return { title: "Creator not found" };
  return {
    title: creator.display_name,
    description: creator.bio.slice(0, 160) || `Photographer in ${creator.district}, Nepal`,
  };
}

export default async function CreatorPage({ params }: Props) {
  const { id } = await params;
  const [creator, reviews, choices] = await Promise.all([
    serverGet<CreatorDetail>(`/api/v1/creators/${id}/`),
    serverGet<Paginated<Review>>(`/api/v1/creators/${id}/reviews/`),
    serverGet<Choices>("/api/v1/choices/"),
  ]);
  if (!creator) notFound();

  const languageLabel = Object.fromEntries(
    (choices?.languages ?? []).map((language) => [language.value, language.label]),
  );
  const place = [creator.city, creator.district].filter(Boolean).join(", ");

  return (
    <Container className="grid gap-8 py-8 lg:grid-cols-[1fr_340px]">
      <div className="space-y-8">
        <header className="flex flex-wrap items-start gap-5">
          <div className="grid h-20 w-20 place-items-center rounded-2xl bg-brand-100 text-2xl font-bold text-brand-600">
            {initials(creator.display_name)}
          </div>
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-bold">{creator.display_name}</h1>
              {creator.is_verified && <VerifiedBadge />}
            </div>
            <p className="text-muted">{place || "Nepal"}</p>
            <div className="flex flex-wrap gap-1.5">
              {creator.offers_photo && <Badge>Photography</Badge>}
              {creator.offers_video && <Badge>Videography</Badge>}
              {creator.specialisation_details.map((category) => (
                <Badge key={category.id} tone="brand">
                  {category.name}
                </Badge>
              ))}
            </div>
          </div>
        </header>

        {creator.bio && (
          <section>
            <h2 className="mb-2 text-lg font-semibold">About</h2>
            <p className="whitespace-pre-line text-stone-700">{creator.bio}</p>
          </section>
        )}

        <section className="grid gap-4 sm:grid-cols-2">
          <Card>
            <h3 className="mb-1 text-sm font-semibold text-muted">Gear</h3>
            <p className="whitespace-pre-line text-sm">{creator.gear || "Not listed"}</p>
          </Card>
          <Card>
            <h3 className="mb-1 text-sm font-semibold text-muted">Languages</h3>
            <p className="text-sm">
              {creator.languages.map((code) => languageLabel[code] ?? code).join(", ") ||
                "Not listed"}
            </p>
          </Card>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Packages</h2>
          {creator.packages.length === 0 ? (
            <p className="text-sm text-muted">No packages yet. Message the creator for a quote.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {creator.packages.map((pkg) => (
                <Card key={pkg.id} className="flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">{pkg.title}</h3>
                    {pkg.category_name && <Badge tone="brand">{pkg.category_name}</Badge>}
                  </div>
                  <p className="mt-1 flex-1 text-sm text-muted">{pkg.description}</p>
                  <p className="mt-3 text-lg font-bold">
                    {formatNPR(pkg.price_npr)}{" "}
                    <span className="text-sm font-normal text-muted">
                      {RATE_LABEL[pkg.rate_type]}
                    </span>
                  </p>
                </Card>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Portfolio</h2>
          <Portfolio albums={creator.albums} />
        </section>

        <section>
          <h2 className="mb-1 text-lg font-semibold">Reviews</h2>
          <p className="mb-3 text-sm text-muted">
            Only clients who completed a booking with {creator.display_name} can leave a review.
          </p>
          {!reviews || reviews.results.length === 0 ? (
            <p className="text-sm text-muted">No reviews yet.</p>
          ) : (
            <ul className="space-y-3">
              {reviews.results.map((review) => (
                <li key={review.id}>
                  <Card>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Stars rating={review.rating} />
                      <span className="text-xs text-muted">
                        {review.client_name} · {review.package_title ?? "Custom booking"} · shoot on{" "}
                        {formatDate(review.event_date)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-stone-700">{review.comment}</p>
                    <div className="mt-2 flex justify-between">
                      <Badge tone="green">Verified booking</Badge>
                      <ReportReview reviewId={review.id} />
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card className="space-y-3">
          <div>
            <p className="text-sm text-muted">Starting from</p>
            <p className="text-2xl font-bold">
              {creator.starting_price_npr !== null
                ? formatNPR(creator.starting_price_npr)
                : "On request"}
            </p>
          </div>
          <Stars rating={creator.average_rating} count={creator.review_count} />
          <CreatorActions creator={creator} choices={choices} />
        </Card>
      </aside>
    </Container>
  );
}
