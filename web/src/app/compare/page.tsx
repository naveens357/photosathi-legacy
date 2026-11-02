/**
 * Compare two creators side by side (D-035): price, rating, services,
 * shoot types, location, languages, gear, packages, portfolio size and,
 * for studios, the team. Content creators and influencers also show a
 * follower count, labelled self-reported because nobody checks it (D-043).
 *
 * Rendered on the server from the public creator API, so the numbers are
 * the same ones shown on each profile. "Lower price" and "Higher rated"
 * tags are only shown when there is a real difference, and a rating only
 * counts when it has reviews behind it (playbook §6).
 */
import {
  ArrowLeft,
  BadgeCheck,
  MessageSquareQuote,
  GitCompareArrows,
  ImageOff,
  type LucideIcon,
  Trophy,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Avatar } from "@/components/Avatar";
import {
  Badge,
  ButtonLink,
  Container,
  EmptyState,
  PageHeader,
  Price,
  Rating,
  VerifiedBadge,
} from "@/components/ui";
import { mediaUrl } from "@/lib/api";
import { focusStyle, formatCount, TEAM_ROLE_LABEL } from "@/lib/format";
import { serverGet } from "@/lib/server-api";
import type { CreatorDetail } from "@/lib/types";
import { Photo } from "@/components/Photo";

export const metadata: Metadata = { title: "Compare creators" };

type Props = { searchParams: Promise<{ ids?: string }> };

/** Index of the single best value, or null for a tie or missing data. */
function best(values: (number | null)[], prefer: "low" | "high"): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return null;
  const target = prefer === "low" ? Math.min(...present) : Math.max(...present);
  const winners = values.flatMap((v, i) => (v === target ? [i] : []));
  return winners.length === 1 ? winners[0] : null;
}

function WinnerTag({ icon: Icon = Trophy, children }: { icon?: LucideIcon; children: ReactNode }) {
  return (
    <span className="type-body-sm mt-1 flex w-fit items-center gap-1 font-semibold text-success-text">
      <Icon className="h-4 w-4" aria-hidden />
      {children}
    </span>
  );
}

function List({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <span className="text-muted">{empty}</span>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li key={item}>
          <Badge>{item}</Badge>
        </li>
      ))}
    </ul>
  );
}

export default async function ComparePage({ searchParams }: Props) {
  const { ids = "" } = await searchParams;
  const wanted = [...new Set(ids.split(",").map(Number))]
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 2);
  const creators = (
    await Promise.all(wanted.map((id) => serverGet<CreatorDetail>(`/api/v1/creators/${id}/`)))
  ).filter((c): c is CreatorDetail => c !== null);

  if (creators.length < 2) {
    return (
      <Container className="py-10">
        <PageHeader
          title="Compare creators"
          actions={
            <ButtonLink
              href={`/quotes/new?creators=${creators.map((c) => c.id).join(",")}`}
              icon={MessageSquareQuote}
            >
              Ask both for a price
            </ButtonLink>
          }
        />
        <EmptyState
          icon={GitCompareArrows}
          title="Pick two creators to compare"
          text="Press Compare on two creator cards or profiles, then open the comparison from the bar at the bottom of the screen."
          action={<ButtonLink href="/creators">Find creators</ButtonLink>}
        />
      </Container>
    );
  }

  const cheaper = best(
    creators.map((c) => c.starting_price_npr),
    "low",
  );
  const rated = best(
    creators.map((c) => (c.review_count > 0 ? c.average_rating : null)),
    "high",
  );
  const reviewed = best(
    creators.map((c) => c.review_count),
    "high",
  );

  const rows: { label: string; cell: (c: CreatorDetail, i: number) => ReactNode }[] = [
    {
      label: "Starting price",
      cell: (c, i) => (
        <>
          <Price amount={c.starting_price_npr} />
          {cheaper === i && <WinnerTag>Lower price</WinnerTag>}
        </>
      ),
    },
    {
      label: "Rating",
      cell: (c, i) => (
        <>
          <Rating rating={c.average_rating} count={c.review_count} />
          {rated === i && <WinnerTag>Higher rated</WinnerTag>}
          {rated === null && reviewed === i && <WinnerTag>More reviews</WinnerTag>}
        </>
      ),
    },
    {
      label: "Type",
      cell: (c) => (
        <span className="flex flex-wrap items-center gap-2">
          {c.kind === "studio" ? "Studio" : "Freelancer"}
          {c.is_verified && <VerifiedBadge />}
        </span>
      ),
    },
    {
      label: "Location",
      cell: (c) => [c.city, c.district].filter(Boolean).join(", ") || "Not set",
    },
    {
      label: "Services",
      cell: (c) => (
        <List
          items={[
            c.offers_photo && "Photography",
            c.offers_video && "Video",
            c.offers_content && "Content creation",
            c.offers_editing && "Editing",
            c.offers_drone && "Drone",
          ].filter((s): s is string => Boolean(s))}
          empty="Not set"
        />
      ),
    },
    {
      label: "Shoot types",
      cell: (c) => <List items={c.specialisation_details.map((s) => s.name)} empty="Not set" />,
    },
    {
      label: "Languages",
      cell: (c) => (
        <List
          items={c.languages.map((l) => l.charAt(0).toUpperCase() + l.slice(1))}
          empty="Not set"
        />
      ),
    },
    {
      label: "Packages",
      cell: (c) => {
        const packages = c.packages.filter((p) => p.is_active);
        if (packages.length === 0) return <span className="text-muted">No packages listed</span>;
        return (
          <ul className="space-y-2">
            {packages.map((p) => (
              <li key={p.id} className="rounded-sm bg-sunken px-3 py-2">
                <p className="font-semibold">{p.title}</p>
                <Price amount={p.price_npr} rate={p.rate_type} />
              </li>
            ))}
          </ul>
        );
      },
    },
    {
      label: "Portfolio",
      cell: (c) => {
        const photos = c.albums.reduce((sum, a) => sum + a.photos.length, 0);
        const videos = c.albums.reduce((sum, a) => sum + a.videos.length, 0);
        return `${c.albums.length} album${c.albums.length === 1 ? "" : "s"} · ${photos} photo${
          photos === 1 ? "" : "s"
        } · ${videos} video${videos === 1 ? "" : "s"}`;
      },
    },
    {
      label: "Gear",
      cell: (c) => c.gear || <span className="text-muted">Not listed</span>,
    },
  ];
  // Only when it means something for at least one of the two (D-043);
  // D-073: the bigger audience and the higher views get a tag, and each
  // number says whether PhotoSathi checked it.
  const moreFollowers = best(
    creators.map((c) => c.followers),
    "high",
  );
  const moreViews = best(
    creators.map((c) => c.avg_views),
    "high",
  );
  const audience = (value: number | null, checked: boolean) =>
    value === null ? (
      <span className="text-muted">Not stated</span>
    ) : (
      <span className="tabular-nums">
        {formatCount(value)}{" "}
        <span className="text-muted">
          {checked ? "(checked by PhotoSathi)" : "(self-reported)"}
        </span>
      </span>
    );
  if (creators.some((c) => c.followers !== null)) {
    rows.push({
      label: "Followers",
      cell: (c, i) => (
        <>
          {audience(c.followers, c.followers_checked)}
          {moreFollowers === i && <WinnerTag>More followers</WinnerTag>}
        </>
      ),
    });
  }
  if (creators.some((c) => c.avg_views !== null)) {
    rows.push({
      label: "Average views",
      cell: (c, i) => (
        <>
          {audience(c.avg_views, c.followers_checked)}
          {moreViews === i && <WinnerTag>More views</WinnerTag>}
        </>
      ),
    });
  }
  if (creators.some((c) => c.kind === "studio")) {
    rows.push({
      label: "Team",
      cell: (c) =>
        c.kind !== "studio" ? (
          <span className="text-muted">Works alone</span>
        ) : (
          <List
            items={c.team.map((m) => `${m.display_name} (${TEAM_ROLE_LABEL[m.role]})`)}
            empty="Team not listed"
          />
        ),
    });
  }

  return (
    <Container className="py-10">
      <Link
        href="/creators"
        className="type-body-sm mb-4 inline-flex items-center gap-1 font-semibold text-brand-text hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to search
      </Link>
      <PageHeader
        title="Compare creators"
        description="Prices, reviews and services side by side. Reviews only come from completed bookings."
      />

      <div className="overflow-hidden rounded-md border border-line bg-surface">
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">
            {creators[0].display_name} compared with {creators[1].display_name}
          </caption>
          <thead>
            <tr>
              {creators.map((c) => {
                const cover = mediaUrl(c.cover_thumbnail);
                return (
                  <th
                    key={c.id}
                    scope="col"
                    className="border-b border-line p-3 align-top font-normal first:border-r sm:p-5"
                  >
                    <div className="aspect-[16/10] overflow-hidden rounded-sm bg-sunken">
                      {cover ? (
                        <Photo
                          src={cover}
                          alt=""
                          style={focusStyle(c.cover_focus)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="grid h-full place-items-center text-muted">
                          <ImageOff className="h-6 w-6" aria-hidden />
                        </div>
                      )}
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <Avatar name={c.display_name} src={c.avatar} size="sm" />
                      <p className="type-h4 min-w-0 break-words">{c.display_name}</p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <ButtonLink href={`/creators/${c.id}`} size="sm">
                        View and book
                      </ButtonLink>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          {rows.map((row) => (
            <tbody key={row.label}>
              <tr>
                <th
                  scope="colgroup"
                  colSpan={2}
                  className="type-body-sm bg-sunken px-3 py-2 font-bold text-muted sm:px-5"
                >
                  {row.label}
                </th>
              </tr>
              <tr>
                {creators.map((c, i) => (
                  <td
                    key={c.id}
                    className="type-body-sm border-line p-3 align-top break-words first:border-r sm:p-5"
                  >
                    {row.cell(c, i)}
                  </td>
                ))}
              </tr>
            </tbody>
          ))}
        </table>
      </div>
      <p className="type-body-sm mt-4 flex items-center gap-1.5 text-muted">
        <BadgeCheck className="h-4 w-4" aria-hidden />
        Tags appear only when one creator is clearly ahead; ties show no tag.
      </p>
    </Container>
  );
}
