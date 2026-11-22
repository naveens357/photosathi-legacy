/**
 * Search-result card for one creator (playbook §6 "card anatomy"):
 * stable 4:3 photo, name, specialty and service area, rating with its
 * count, and a price with its basis. The whole card links to the profile;
 * the Compare and save (heart) buttons sit on the photo, outside the link
 * (D-035, D-038). Services include content creation and editing (D-043).
 */
import { ImageOff, MapPin } from "lucide-react";
import Link from "next/link";

import { mediaUrl } from "@/lib/api";
import { serviceNames, focusStyle } from "@/lib/format";
import type { CreatorProfile } from "@/lib/types";

import { Avatar } from "./Avatar";
import { CompareToggle } from "./Compare";
import { FavouriteToggle } from "./FavouriteToggle";
import { Price, Rating, Skeleton, VerifiedBadge } from "./ui";
import { Photo } from "./Photo";

/**
 * @param linkSuffix - added to the profile link, e.g. "?project=4", so a
 *   search started from a project keeps that project when a card is
 *   opened (D-044).
 */
export function CreatorCard({
  creator,
  linkSuffix = "",
  reasons,
}: {
  creator: CreatorProfile;
  linkSuffix?: string;
  /** Why the assistant suggested this creator (D-077), e.g. "Shoots Wedding". */
  reasons?: string[];
}) {
  const cover = mediaUrl(creator.cover_thumbnail);
  const place = [creator.city, creator.district].filter(Boolean).join(", ");
  const specialties = creator.specialisation_details.map((category) => category.name);
  // "Photo & Video", or "Photo, Video & Content" for three or more.
  const names = serviceNames(creator);
  const services =
    names.length > 2 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : names.join(" & ");

  return (
    <div className="relative">
      <Link
        href={`/creators/${creator.id}${linkSuffix}`}
        className="card-lift group flex h-full flex-col overflow-hidden rounded-md border border-line bg-surface hover:shadow-md"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-sunken">
          {cover ? (
            <Photo
              src={cover}
              alt=""
              style={focusStyle(creator.cover_focus)}
              className="h-full w-full object-cover"
              loading="lazy"
              width={400}
              height={300}
            />
          ) : (
            <div className="type-body-sm flex h-full flex-col items-center justify-center gap-2 text-muted">
              <ImageOff className="h-6 w-6" aria-hidden />
              No portfolio photos yet
            </div>
          )}
          {creator.avatar && (
            <Avatar
              name={creator.display_name}
              src={creator.avatar}
              className="absolute bottom-3 left-3 ring-2 ring-surface"
            />
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <h3 className="type-h4 min-w-0 break-words group-hover:text-brand-text">
              {creator.display_name}
            </h3>
            {creator.is_verified && <VerifiedBadge />}
          </div>
          <p className="type-body-sm text-muted">
            {creator.kind === "studio" && (
              <span className="font-semibold text-brand-text">Studio · </span>
            )}
            {services}
            {specialties.length > 0 && ` · ${specialties.slice(0, 2).join(", ")}`}
            {specialties.length > 2 && ` +${specialties.length - 2}`}
          </p>
          <p className="type-body-sm flex items-center gap-1 text-muted">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden />
            {place || "Location not set"}
          </p>
          {reasons && reasons.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Why suggested">
              {reasons.map((reason) => (
                <li
                  key={reason}
                  className="type-caption rounded-full bg-brand-soft px-2 py-0.5 font-semibold text-brand-text"
                >
                  {reason}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <Rating rating={creator.average_rating} count={creator.review_count} />
            <Price amount={creator.starting_price_npr} prefix="From" />
          </div>
        </div>
      </Link>
      <div className="absolute left-3 top-3">
        <CompareToggle pick={{ id: creator.id, name: creator.display_name, cover }} />
      </div>
      <div className="absolute right-3 top-3">
        <FavouriteToggle creatorId={creator.id} name={creator.display_name} />
      </div>
    </div>
  );
}

/**
 * Shimmering placeholders shaped like creator cards (D-054), shown while
 * search results or saved creators load, so the grid doesn't jump.
 */
export function CreatorCardSkeletons({ count = 6, label }: { count?: number; label: string }) {
  return (
    <div role="status" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-md border border-line bg-surface">
          <Skeleton className="aspect-[4/3] rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
            <div className="flex justify-between border-t border-line pt-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
