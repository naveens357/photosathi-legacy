/**
 * Public creator profile, ordered as the playbook suggests (§6): who they
 * are and the main action, then the portfolio, services and prices,
 * background, how booking works, and reviews.
 *
 * Rendered on the server so profiles are indexed by search engines (D-004);
 * the interactive parts are client components. Content creators,
 * influencers and editors show their services, social links and a
 * self-reported follower count (D-043).
 */
import {
  Building2,
  CalendarCheck,
  Camera,
  ExternalLink,
  Eye,
  Globe,
  Languages,
  MapPin,
  Megaphone,
  MessageSquareText,
  PackageCheck,
  Plane,
  Scissors,
  Undo2,
  Users,
  Video,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AvailabilityCalendar } from "@/components/AvailabilityCalendar";
import { Avatar } from "@/components/Avatar";
import { CompareToggle } from "@/components/Compare";
import { FavouriteToggle } from "@/components/FavouriteToggle";
import { SimilarCreators } from "@/components/Recommendations";
import { Badge, Card, Container, Price, Rating, Stars, VerifiedBadge } from "@/components/ui";
import { mediaUrl } from "@/lib/api";
import { formatCount, formatDate, initials, TEAM_ROLE_LABEL } from "@/lib/format";
import { serverGet } from "@/lib/server-api";
import type { Choices, CreatorDetail, Paginated, Review } from "@/lib/types";

import { CreatorActions, ReportReview, ReviewReplyEditor } from "./CreatorActions";
import { Portfolio } from "./Portfolio";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const creator = await serverGet<CreatorDetail>(`/api/v1/creators/${id}/`);
  if (!creator) return { title: "Creator not found" };
  const description = creator.bio.slice(0, 160) || `Creator in ${creator.district}, Nepal`;
  // D-064: a shared profile link shows their work, name and starting price.
  const cover = creator.albums.flatMap((album) => album.photos)[0];
  const price = creator.starting_price_npr
    ? ` · from NPR ${creator.starting_price_npr.toLocaleString("en-IN")}`
    : "";
  return {
    title: creator.display_name,
    description,
    openGraph: {
      title: `${creator.display_name}${price}`,
      description,
      type: "profile",
      images: cover
        ? [{ url: mediaUrl(cover.image) ?? cover.image, width: cover.width, height: cover.height }]
        : undefined,
    },
  };
}

/** What happens after a client presses "Request a booking" (D-018). */
const BOOKING_TERMS = [
  {
    icon: MessageSquareText,
    text: "Sending a request is free. No payment is taken through PhotoSathi at this stage.",
  },
  {
    icon: CalendarCheck,
    text: "The creator accepts, declines or suggests another price. The booking is confirmed only when you both agree.",
  },
  {
    icon: Undo2,
    text: "Either of you can cancel before the work is delivered. Agree any advance or travel costs with the creator in chat.",
  },
  {
    icon: PackageCheck,
    text: "After the shoot the creator shares your files as a Google Drive, Dropbox or OneDrive link. You confirm when you've received them.",
  },
];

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
  const languages = creator.languages.map((code) => languageLabel[code] ?? code);
  const nicheLabel = Object.fromEntries(
    (choices?.niches ?? []).map((niche) => [niche.value, niche.label]),
  );
  const place = [creator.city, creator.district].filter(Boolean).join(", ");
  const firstName = creator.display_name.split(" ")[0];
  // Social pages, in a fixed order; the API already checked each link
  // points at its own site (D-043).
  const socials = [
    { label: "Instagram", href: creator.instagram_url },
    { label: "TikTok", href: creator.tiktok_url },
    { label: "YouTube", href: creator.youtube_url },
  ].filter((link) => link.href);

  // D-066: structured data, so search results can show the rating and
  // price range. "<" is escaped so profile text can never close the tag.
  const cover = creator.albums.flatMap((album) => album.photos)[0];
  const structured = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: creator.display_name,
    description: creator.bio.slice(0, 300) || undefined,
    image: cover ? (mediaUrl(cover.image) ?? undefined) : undefined,
    address: {
      "@type": "PostalAddress",
      addressLocality: creator.city || undefined,
      addressRegion: creator.district || undefined,
      addressCountry: "NP",
    },
    priceRange: creator.starting_price_npr
      ? `From NPR ${creator.starting_price_npr.toLocaleString("en-IN")}`
      : undefined,
    sameAs: socials.length ? socials.map((link) => link.href) : undefined,
    aggregateRating:
      creator.review_count > 0 && creator.average_rating !== null
        ? {
            "@type": "AggregateRating",
            ratingValue: creator.average_rating,
            reviewCount: creator.review_count,
            bestRating: 5,
            worstRating: 1,
          }
        : undefined,
  };

  return (
    <Container className="py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structured).replace(/</g, "\\u003c"),
        }}
      />
      <header className="flex flex-col gap-4 border-b border-line pb-8">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={creator.display_name} src={creator.avatar} size="lg" />
          <h1 className="type-h1 min-w-0 break-words">{creator.display_name}</h1>
          {creator.kind === "studio" && (
            <Badge tone="brand" icon={Building2}>
              Studio
            </Badge>
          )}
          {creator.is_verified && <VerifiedBadge />}
        </div>
        <div className="type-body flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
          <span className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4" aria-hidden />
            {place ? `Based in ${place}` : "Location not set"}
          </span>
          {creator.offers_photo && (
            <span className="flex items-center gap-1.5">
              <Camera className="h-4 w-4" aria-hidden />
              Photography
            </span>
          )}
          {creator.offers_video && (
            <span className="flex items-center gap-1.5">
              <Video className="h-4 w-4" aria-hidden />
              Videography
            </span>
          )}
          {creator.offers_content && (
            <span className="flex items-center gap-1.5">
              <Megaphone className="h-4 w-4" aria-hidden />
              Content creation
            </span>
          )}
          {creator.offers_drone && (
            <span className="flex items-center gap-1.5">
              <Plane className="h-4 w-4" aria-hidden />
              Drone
            </span>
          )}
          {creator.offers_editing && (
            <span className="flex items-center gap-1.5">
              <Scissors className="h-4 w-4" aria-hidden />
              Editing
            </span>
          )}
          <Rating rating={creator.average_rating} count={creator.review_count} />
          {creator.website && (
            <a
              href={creator.website}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="flex items-center gap-1.5 font-medium text-brand-text hover:underline"
            >
              <Globe className="h-4 w-4" aria-hidden />
              Website
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </div>
        {(socials.length > 0 || creator.followers !== null || creator.avg_views !== null) && (
          <div className="type-body flex flex-wrap items-center gap-x-5 gap-y-2">
            {creator.followers !== null && (
              <span className="flex items-center gap-1.5 text-muted">
                <Users className="h-4 w-4" aria-hidden />
                {/* Self-reported unless an admin checked it (D-043, D-073). */}
                <span>
                  <span className="font-semibold text-ink">{formatCount(creator.followers)}</span>{" "}
                  follower{creator.followers === 1 ? "" : "s"}{" "}
                  {creator.followers_checked ? "(checked by PhotoSathi)" : "(self-reported)"}
                </span>
              </span>
            )}
            {creator.avg_views !== null && (
              <span className="flex items-center gap-1.5 text-muted">
                <Eye className="h-4 w-4" aria-hidden />
                <span>
                  <span className="font-semibold text-ink">{formatCount(creator.avg_views)}</span>{" "}
                  average views {creator.followers_checked ? "(checked)" : "(self-reported)"}
                </span>
              </span>
            )}
            {socials.map((link) => (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 font-medium text-brand-text hover:underline"
              >
                <ExternalLink className="h-4 w-4" aria-hidden />
                {link.label}
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            ))}
          </div>
        )}
        {creator.studios.length > 0 && (
          <p className="type-body text-muted">
            Works with{" "}
            {creator.studios.map((studio, index) => (
              <span key={studio.id}>
                {index > 0 && ", "}
                <Link
                  href={`/creators/${studio.id}`}
                  className="font-semibold text-brand-text hover:underline"
                >
                  {studio.name}
                </Link>
              </span>
            ))}
          </p>
        )}
        {creator.specialisation_details.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Specialties">
            {creator.specialisation_details.map((category) => (
              <li key={category.id}>
                <Badge tone="brand">{category.name}</Badge>
              </li>
            ))}
          </ul>
        )}
      </header>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px]">
        <aside className="order-first lg:order-none lg:col-start-2 lg:row-start-1">
          <Card className="space-y-4 lg:sticky lg:top-[calc(var(--header-h,72px)+1rem)]">
            <div>
              <p className="type-body-sm text-muted">Packages start at</p>
              <Price amount={creator.starting_price_npr} size="lg" />
            </div>
            <CreatorActions creator={creator} choices={choices} />
            <div className="grid grid-cols-2 gap-2">
              <FavouriteToggle
                creatorId={creator.id}
                name={creator.display_name}
                variant="inline"
              />
              <CompareToggle
                variant="inline"
                pick={{
                  id: creator.id,
                  name: creator.display_name,
                  cover: mediaUrl(creator.cover_thumbnail),
                }}
              />
            </div>
          </Card>
        </aside>

        <div className="min-w-0 space-y-12 lg:col-start-1 lg:row-start-1">
          <section aria-labelledby="portfolio-heading">
            <h2 id="portfolio-heading" className="type-h2 mb-4">
              Portfolio
            </h2>
            <Portfolio albums={creator.albums} creatorName={creator.display_name} />
          </section>

          {creator.kind === "studio" && (
            <section aria-labelledby="team-heading">
              <h2 id="team-heading" className="type-h2 mb-1">
                The team
              </h2>
              <p className="type-body-sm mb-4 text-muted">
                People on PhotoSathi confirmed they work with {creator.display_name}. Others are
                listed by the studio and aren&apos;t on PhotoSathi.
              </p>
              {creator.team.length === 0 ? (
                <p className="type-body text-muted">The studio hasn&apos;t listed its team yet.</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {creator.team.map((member) => (
                    <li
                      key={member.id}
                      className="flex items-center gap-3 rounded-md border border-line bg-surface p-4"
                    >
                      <span className="type-body-sm grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sunken font-semibold">
                        {initials(member.display_name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        {member.creator ? (
                          <Link
                            href={`/creators/${member.creator}`}
                            className="type-body font-semibold text-brand-text hover:underline"
                          >
                            {member.display_name}
                          </Link>
                        ) : (
                          <p className="type-body font-semibold">{member.display_name}</p>
                        )}
                        <p className="type-body-sm text-muted">
                          {TEAM_ROLE_LABEL[member.role]}
                          {!member.on_photosathi && " · not on PhotoSathi"}
                        </p>
                      </div>
                      {!member.on_photosathi && member.link && (
                        <a
                          href={member.link}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="type-body-sm flex items-center gap-1 font-medium text-brand-text hover:underline"
                        >
                          Their page
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section aria-labelledby="packages-heading">
            <h2 id="packages-heading" className="type-h2 mb-4">
              Services and prices
            </h2>
            {creator.packages.length === 0 ? (
              <p className="type-body text-muted">
                {firstName} hasn&apos;t listed packages yet. Send a message to ask for a quote.
              </p>
            ) : (
              <ul className="divide-y divide-line rounded-md border border-line bg-surface">
                {creator.packages.map((pkg) => (
                  <li key={pkg.id} className="flex flex-wrap items-start justify-between gap-4 p-5">
                    <div className="min-w-0 max-w-prose">
                      <h3 className="type-h4">{pkg.title}</h3>
                      {pkg.category_name && (
                        <p className="type-body-sm text-muted">{pkg.category_name}</p>
                      )}
                      {pkg.description && <p className="type-body mt-1">{pkg.description}</p>}
                      <p className="type-body-sm mt-1 text-muted">
                        Cancellation: {pkg.cancellation_text}
                      </p>
                    </div>
                    <Price amount={pkg.price_npr} rate={pkg.rate_type} />
                  </li>
                ))}
              </ul>
            )}
            <p className="type-body-sm mt-3 text-muted">
              Prices are set by the creator. Travel and extra editing are agreed in chat before you
              confirm.
            </p>
          </section>

          <section aria-labelledby="availability-heading">
            <h2 id="availability-heading" className="type-h2 mb-1">
              Availability
            </h2>
            <p className="type-body-sm mb-4 text-muted">
              Pick a free day before you request. Crossed-out days are already taken.
            </p>
            <AvailabilityCalendar creatorId={creator.id} />
          </section>

          <section aria-labelledby="about-heading" className="space-y-4">
            <h2 id="about-heading" className="type-h2">
              About {firstName}
            </h2>
            {creator.bio ? (
              <p className="type-body prose-width whitespace-pre-line">{creator.bio}</p>
            ) : (
              <p className="type-body text-muted">No introduction yet.</p>
            )}
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="type-body-sm flex items-center gap-1.5 font-semibold">
                  <Camera className="h-4 w-4 text-muted" aria-hidden />
                  Gear
                </dt>
                <dd className="type-body mt-1 whitespace-pre-line">
                  {creator.gear || "Not listed"}
                </dd>
              </div>
              <div>
                <dt className="type-body-sm flex items-center gap-1.5 font-semibold">
                  <Languages className="h-4 w-4 text-muted" aria-hidden />
                  Works in
                </dt>
                <dd className="type-body mt-1">{languages.join(", ") || "Not listed"}</dd>
              </div>
            </dl>
          </section>

          {/* D-070: influencer niches and a studio's office on the map. */}
          {creator.content_niches.length > 0 && (
            <section aria-labelledby="niches-heading">
              <h2 id="niches-heading" className="type-h2 mb-4">
                Makes content about
              </h2>
              <ul className="flex flex-wrap gap-2">
                {creator.content_niches.map((niche) => (
                  <li key={niche}>
                    <a
                      href={`/creators?service=content&niche=${niche}`}
                      className="type-body-sm inline-flex min-h-9 items-center rounded-full border border-line-strong px-3 hover:bg-sunken"
                    >
                      {nicheLabel[niche] ?? niche}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(creator.map_embed_url || creator.map_link) && (
            <section aria-labelledby="map-heading">
              <h2 id="map-heading" className="type-h2 mb-4">
                Where to find {creator.kind === "studio" ? "the studio" : firstName}
              </h2>
              {creator.map_embed_url && (
                <div className="overflow-hidden rounded-md border border-line">
                  <iframe
                    src={creator.map_embed_url}
                    title={`Map: ${creator.display_name}`}
                    className="h-72 w-full"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              )}
              {creator.map_link && (
                <a
                  href={creator.map_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="type-body-sm mt-3 inline-flex items-center gap-1.5 font-semibold text-brand-text hover:underline"
                >
                  <MapPin className="h-4 w-4" aria-hidden />
                  Open in Google Maps
                </a>
              )}
            </section>
          )}
          <section aria-labelledby="terms-heading">
            <h2 id="terms-heading" className="type-h2 mb-4">
              How booking works
            </h2>
            <ul className="space-y-3">
              {BOOKING_TERMS.map(({ icon: Icon, text }) => (
                <li key={text} className="type-body flex gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-text" aria-hidden />
                  <span className="prose-width">{text}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="reviews-heading">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <h2 id="reviews-heading" className="type-h2">
                Reviews
              </h2>
              <Rating rating={creator.average_rating} count={creator.review_count} />
            </div>
            <p className="type-body-sm mb-4 text-muted">
              Only clients who completed a booking with {firstName} can review, and every review
              must explain its rating.
            </p>
            {/* Part ratings (D-062), once at least one client gave them. */}
            {Object.values(creator.rating_breakdown).some((v) => v !== null) && (
              <dl className="type-body-sm mb-4 flex flex-wrap gap-x-6 gap-y-1">
                {(
                  [
                    ["quality", "Quality of work"],
                    ["communication", "Communication"],
                    ["punctuality", "On time"],
                  ] as const
                ).map(([key, label]) =>
                  creator.rating_breakdown[key] !== null ? (
                    <div key={key} className="flex gap-1.5">
                      <dt className="text-muted">{label}</dt>
                      <dd className="font-semibold">
                        {creator.rating_breakdown[key]?.toFixed(1)} / 5
                      </dd>
                    </div>
                  ) : null,
                )}
              </dl>
            )}
            {!reviews || reviews.results.length === 0 ? (
              <p className="type-body text-muted">No reviews yet.</p>
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {reviews.results.map((review) => (
                  <li key={review.id} className="space-y-2 py-5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Stars value={review.rating} />
                      <span className="type-body-sm font-semibold">{review.client_name}</span>
                      <Badge tone="success">Completed booking</Badge>
                    </div>
                    <p className="type-body prose-width">{review.comment}</p>
                    {review.reply && (
                      <div className="prose-width ml-4 border-l-2 border-line pl-4">
                        <p className="type-body-sm font-semibold">Reply from {firstName}</p>
                        <p className="type-body whitespace-pre-line">{review.reply}</p>
                      </div>
                    )}
                    <div className="type-body-sm flex flex-wrap items-center justify-between gap-2 text-muted">
                      <span>
                        {review.package_title ?? "Custom booking"} · shoot on{" "}
                        {formatDate(review.event_date)}
                      </span>
                      <span className="flex flex-wrap items-center gap-3">
                        <ReviewReplyEditor
                          creatorId={creator.id}
                          reviewId={review.id}
                          reply={review.reply}
                        />
                        <ReportReview reviewId={review.id} />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      {/* D-077: other creators with the same shoot types, place and price. */}
      <div className="mt-12">
        <SimilarCreators creatorId={creator.id} />
      </div>
    </Container>
  );
}
