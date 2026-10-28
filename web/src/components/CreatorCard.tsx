/**
 * Search-result card for one creator: cover photo, name, place, skills,
 * rating and starting price.
 */
import Link from "next/link";

import { mediaUrl } from "@/lib/api";
import { formatNPR, initials } from "@/lib/format";
import type { CreatorProfile } from "@/lib/types";

import { Badge, Stars, VerifiedBadge } from "./ui";

export function CreatorCard({ creator }: { creator: CreatorProfile }) {
  const cover = mediaUrl(creator.cover_thumbnail);
  const place = [creator.city, creator.district].filter(Boolean).join(", ");
  return (
    <Link
      href={`/creators/${creator.id}`}
      className="group overflow-hidden rounded-xl border border-line bg-white transition hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="relative aspect-[4/3] bg-gradient-to-br from-brand-100 to-amber-100">
        {cover ? (
          <img src={cover} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="grid h-full place-items-center text-4xl font-bold text-brand-500/60">
            {initials(creator.display_name)}
          </div>
        )}
        <div className="absolute left-3 top-3 flex gap-1">
          {creator.offers_photo && <Badge>Photo</Badge>}
          {creator.offers_video && <Badge>Video</Badge>}
        </div>
      </div>
      <div className="space-y-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate font-semibold group-hover:text-brand-600">
            {creator.display_name}
          </h3>
          {creator.is_verified && <VerifiedBadge />}
        </div>
        <p className="text-sm text-muted">{place || "Location not set"}</p>
        <div className="flex flex-wrap gap-1">
          {creator.specialisation_details.slice(0, 3).map((category) => (
            <Badge key={category.id} tone="brand">
              {category.name}
            </Badge>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-line pt-2">
          <Stars rating={creator.average_rating} count={creator.review_count} />
          <span className="text-sm">
            {creator.starting_price_npr !== null ? (
              <>
                <span className="text-muted">From </span>
                <span className="font-semibold">{formatNPR(creator.starting_price_npr)}</span>
              </>
            ) : (
              <span className="text-muted">Ask for price</span>
            )}
          </span>
        </div>
      </div>
    </Link>
  );
}
