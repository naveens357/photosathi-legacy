"use client";
/**
 * "Overview" in My studio (D-069): the creator's profile as one page in
 * the style of Upwork's own-profile view. A header card with picture,
 * name, place and buttons, then two columns of sections: a narrow one
 * for quick facts (availability, services, languages, gear, social pages)
 * and a wide one for what clients read first (introduction, prices,
 * portfolio, reviews). Each section has a round pencil or plus button
 * that opens the tab where it is edited, so nothing is edited twice.
 */
import {
  BadgeCheck,
  CalendarDays,
  ExternalLink,
  ImageOff,
  MapPin,
  Package as PackageIcon,
  Pencil,
  Plus,
  Share2,
  Star,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { Photo } from "@/components/Photo";
import { Button, ButtonLink } from "@/components/ui";
import { api, mediaUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatNPR, RATE_LABEL, focusStyle } from "@/lib/format";
import type { Album, Choices, CreatorProfile, Package, Paginated } from "@/lib/types";

export type OverviewTab =
  "Profile" | "Packages" | "Portfolio" | "Availability" | "Team" | "Studios" | "Account";

/** The round outline button beside each section heading. */
function RoundButton({
  label,
  icon: Icon = Pencil,
  onClick,
}: {
  label: string;
  icon?: typeof Pencil;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-brand text-brand-text transition-colors hover:bg-brand-soft active:scale-[0.96]"
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden />
      <span className="sr-only">{label}</span>
    </button>
  );
}

/** One section: a heading with its round button, then the content. */
function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-line px-6 py-7 last:border-b-0 sm:px-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[22px] leading-7 font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A small empty state with a friendly icon, as Upwork shows. */
function Empty({
  icon: Icon,
  text,
  action,
}: {
  icon: typeof Pencil;
  text: string;
  action: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-soft text-brand-text">
        <Icon className="h-8 w-8" aria-hidden />
      </span>
      <p className="type-body text-muted">{text}</p>
      {action}
    </div>
  );
}

export function ProfileOverview({
  profile,
  choices,
  listed,
  onOpen,
}: {
  profile: CreatorProfile;
  choices: Choices;
  /** Finished setup (D-045): only then is there a public page to show. */
  listed: boolean;
  onOpen: (tab: OverviewTab) => void;
}) {
  // The account's picture changes as soon as it is uploaded on the Profile tab.
  const { user } = useAuth();
  const avatar = user?.avatar ?? profile.avatar;
  const [packages, setPackages] = useState<Package[] | null>(null);
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api<Paginated<Package>>("/api/v1/creators/me/packages/")
      .then((page) => setPackages(page.results))
      .catch(() => setPackages([]));
    api<Paginated<Album>>("/api/v1/creators/me/albums/")
      .then((page) => setAlbums(page.results))
      .catch(() => setAlbums([]));
  }, []);

  const languageLabel = Object.fromEntries(choices.languages.map((l) => [l.value, l.label]));
  const place = [profile.city, profile.district].filter(Boolean).join(", ") || "Nepal";
  const services = [
    profile.offers_photo && "Photography",
    profile.offers_video && "Videography",
    profile.offers_content && "Content creation",
    profile.offers_editing && "Editing",
    profile.offers_drone && "Drone",
  ].filter(Boolean) as string[];
  const socials = [
    ["Instagram", profile.instagram_url],
    ["TikTok", profile.tiktok_url],
    ["YouTube", profile.youtube_url],
  ].filter(([, url]) => url);
  const photos = (albums ?? []).flatMap((album) => album.photos).slice(0, 6);
  const activePackages = (packages ?? []).filter((p) => p.is_active);
  // The own-profile API has no starting price, so take the cheapest shown package.
  const startingPrice = activePackages.length
    ? Math.min(...activePackages.map((p) => p.price_npr))
    : (profile.starting_price_npr ?? null);

  async function share() {
    const url = `${window.location.origin}/creators/${profile.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy your profile link", url);
    }
  }

  return (
    <div className="overflow-hidden rounded-[20px] border border-line bg-surface">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-6 border-b border-line px-6 py-8 sm:px-8">
        <div className="relative">
          <Avatar name={profile.display_name} src={avatar} size="xl" />
          <span className="absolute right-0 bottom-0">
            <RoundButton label="Change picture" onClick={() => onOpen("Profile")} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[40px] leading-[1.05] tracking-tight">
              {profile.display_name}
            </h1>
            {profile.is_verified ? (
              <span className="type-body-sm inline-flex items-center gap-1 text-brand-text">
                <BadgeCheck className="h-4 w-4" aria-hidden />
                Verified
              </span>
            ) : (
              <span className="type-body-sm text-muted">Not verified yet</span>
            )}
          </div>
          <p className="type-body mt-2 flex items-center gap-1.5 text-muted">
            <MapPin className="h-4 w-4" aria-hidden />
            {place}
            {profile.kind === "studio" && " · Studio"}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto sm:flex-col sm:items-end">
          <div className="flex flex-wrap gap-3">
            {listed && (
              <ButtonLink href={`/creators/${profile.id}`} variant="secondary" icon={ExternalLink}>
                See public view
              </ButtonLink>
            )}
            <Button icon={Pencil} onClick={() => onOpen("Account")}>
              Account settings
            </Button>
          </div>
          {listed ? (
            <button
              type="button"
              onClick={share}
              className="type-body inline-flex items-center gap-2 font-semibold text-brand-text hover:underline"
            >
              {copied ? "Link copied" : "Share"}
              <Share2 className="h-4 w-4" aria-hidden />
            </button>
          ) : (
            <p className="type-body-sm text-muted">Finish the setup steps above to go live.</p>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-[minmax(260px,0.75fr)_1.6fr]">
        {/* Quick facts */}
        <div className="border-b border-line md:border-r md:border-b-0">
          <div className="px-6 py-7 sm:px-8">
            <div className="space-y-4 rounded-2xl bg-brand-soft p-5">
              <p className="text-[19px] leading-6 font-semibold">Get booked more</p>
              <button
                type="button"
                onClick={() => onOpen("Availability")}
                className="flex w-full items-center justify-between gap-3 text-left text-[15px] hover:underline"
              >
                <span className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4" aria-hidden />
                  Busy days marked
                </span>
                <Pencil className="h-4 w-4 text-muted" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => onOpen("Packages")}
                className="flex w-full items-center justify-between gap-3 text-left text-[15px] hover:underline"
              >
                <span className="flex items-center gap-2">
                  <PackageIcon className="h-4 w-4" aria-hidden />
                  {activePackages.length} package{activePackages.length === 1 ? "" : "s"} on show
                </span>
                <Pencil className="h-4 w-4 text-muted" aria-hidden />
              </button>
            </div>
          </div>
          <Section
            title="Services"
            action={<RoundButton label="Edit services" onClick={() => onOpen("Profile")} />}
          >
            <p className="type-body">{services.join(", ") || "Not set yet"}</p>
          </Section>
          <Section
            title="Languages"
            action={<RoundButton label="Edit languages" onClick={() => onOpen("Profile")} />}
          >
            {profile.languages.length ? (
              <ul className="type-body space-y-1">
                {profile.languages.map((code) => (
                  <li key={code}>{languageLabel[code] ?? code}</li>
                ))}
              </ul>
            ) : (
              <p className="type-body text-muted">Add the languages you work in.</p>
            )}
          </Section>
          <Section
            title="Gear"
            action={<RoundButton label="Edit gear" onClick={() => onOpen("Profile")} />}
          >
            <p className="type-body whitespace-pre-line">
              {profile.gear || "Tell clients what you shoot with."}
            </p>
          </Section>
          <Section
            title="Social pages"
            action={
              <RoundButton label="Add social pages" icon={Plus} onClick={() => onOpen("Profile")} />
            }
          >
            {socials.length ? (
              <ul className="type-body space-y-1">
                {socials.map(([label, url]) => (
                  <li key={label}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brand-text hover:underline"
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="type-body text-muted">None linked yet.</p>
            )}
          </Section>
        </div>

        {/* What clients read first */}
        <div>
          <Section
            title={
              profile.specialisation_details
                .map((c) => c.name)
                .slice(0, 3)
                .join(", ") || "Introduction"
            }
            action={<RoundButton label="Edit introduction" onClick={() => onOpen("Profile")} />}
          >
            <p className="mb-3 text-[20px] font-semibold">
              {startingPrice !== null ? `From ${formatNPR(startingPrice)}` : "No prices yet"}
            </p>
            <p className="type-body whitespace-pre-line text-ink/90">
              {profile.bio || "Write a few lines about your style and the shoots you love."}
            </p>
          </Section>

          <Section
            title="Portfolio"
            action={
              <RoundButton
                label="Add to portfolio"
                icon={Plus}
                onClick={() => onOpen("Portfolio")}
              />
            }
          >
            {albums === null ? (
              <p className="type-body-sm text-muted">Loading…</p>
            ) : photos.length ? (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {photos.map((photo) => (
                  <li key={photo.id} className="aspect-square overflow-hidden rounded-md bg-sunken">
                    <Photo
                      src={mediaUrl(photo.thumbnail) ?? ""}
                      alt=""
                      width={240}
                      height={240}
                      style={focusStyle([photo.focus_x, photo.focus_y])}
                      className="h-full w-full object-cover"
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                icon={ImageOff}
                text="Creators with a portfolio get booked far more often."
                action={
                  <button
                    type="button"
                    onClick={() => onOpen("Portfolio")}
                    className="type-body font-semibold text-brand-text hover:underline"
                  >
                    Add photos
                  </button>
                }
              />
            )}
          </Section>

          <Section
            title="Packages"
            action={
              <RoundButton label="Add a package" icon={Plus} onClick={() => onOpen("Packages")} />
            }
          >
            {packages === null ? (
              <p className="type-body-sm text-muted">Loading…</p>
            ) : activePackages.length ? (
              <ul className="divide-y divide-line">
                {activePackages.map((pkg) => (
                  <li key={pkg.id} className="flex items-center justify-between gap-4 py-3">
                    <span className="type-body font-medium">{pkg.title}</span>
                    <span className="type-body text-muted">
                      {formatNPR(pkg.price_npr)} {RATE_LABEL[pkg.rate_type]}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                icon={PackageIcon}
                text="Add at least one package so clients can see your prices."
                action={
                  <button
                    type="button"
                    onClick={() => onOpen("Packages")}
                    className="type-body font-semibold text-brand-text hover:underline"
                  >
                    Add a package
                  </button>
                }
              />
            )}
          </Section>

          <Section title="Reviews">
            {profile.review_count ? (
              <p className="type-body flex items-center gap-2">
                <Star className="h-5 w-5 fill-accent text-accent" aria-hidden />
                <strong>{profile.average_rating?.toFixed(1)}</strong>
                <span className="text-muted">
                  from {profile.review_count} completed booking
                  {profile.review_count === 1 ? "" : "s"}
                </span>
              </p>
            ) : (
              <p className="type-body text-muted">
                No reviews yet. Clients can review you after a completed booking.
              </p>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
