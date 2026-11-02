"use client";
/**
 * "Finish your profile" checklist at the top of My studio (D-045).
 *
 * Each step says what is missing and opens the tab (or page) where it is
 * filled in. It re-checks every few seconds, so steps tick off as the
 * person saves. Once everything is done it says they are live.
 */
import { CheckCircle2, Circle, PartyPopper } from "lucide-react";
import Link from "next/link";

import { Alert, ButtonLink } from "@/components/ui";
import { ResendVerificationButton } from "@/components/VerifyEmailBanner";
import type { SetupState, SetupStep } from "@/lib/setup";

export type SetupTab = "Profile" | "Packages" | "Portfolio";

const ALL_STEPS: SetupStep["key"][] = [
  "email",
  "name",
  "bio",
  "district",
  "shoot_types",
  "package",
  "portfolio",
];

const STEP_TEXT: Record<SetupStep["key"], string> = {
  email: "Confirm your email address",
  name: "Your name, or your studio's name",
  bio: "A short bio (at least 50 characters)",
  district: "The district you work from",
  shoot_types: "At least one shoot type or content niche",
  package: "At least one package with a price",
  portfolio: "At least one portfolio photo or video",
  audience: "A public Instagram, TikTok or YouTube account with 5,000+ followers",
};

// The email step has no tab: it is done from the emailed link (D-053).
const STEP_TAB: Record<Exclude<SetupStep["key"], "email">, SetupTab> = {
  name: "Profile",
  bio: "Profile",
  district: "Profile",
  shoot_types: "Profile",
  package: "Packages",
  portfolio: "Portfolio",
  audience: "Profile",
};

export function SetupChecklist({
  setup,
  isStudio,
  profileId,
  onOpen,
}: {
  setup: SetupState;
  isStudio: boolean;
  profileId: number;
  onOpen: (tab: SetupTab) => void;
}) {
  if (setup.listed) {
    return (
      <Alert tone="success" title="Your profile is live">
        Clients can now find you in search and send booking requests.{" "}
        <Link href={`/creators/${profileId}`} className="font-semibold underline">
          See your public profile
        </Link>
      </Alert>
    );
  }
  const missing = new Set(setup.missing.map((step) => step.key));
  // D-073: the influencer step is listed only for influencers who still
  // need it; for everyone else it doesn't apply.
  const steps = missing.has("audience") ? [...ALL_STEPS, "audience" as const] : ALL_STEPS;
  const done = steps.length - missing.size;

  return (
    <section
      aria-labelledby="setup-heading"
      className="rounded-md border border-warning-border bg-warning-bg p-5 sm:p-6"
    >
      <h2 id="setup-heading" className="type-h3 text-ink">
        Finish your profile to appear on PhotoSathi
      </h2>
      <p className="type-body-sm mt-1 text-ink">
        Clients can&apos;t find or book you until these are done. {done} of {steps.length} complete.
      </p>
      <ol className="mt-4 grid gap-2 sm:grid-cols-2">
        {steps.map((key) => {
          const ok = !missing.has(key);
          // Individuals change their own name on the Account page.
          const onAccount = key === "name" && !isStudio;
          return (
            <li
              key={key}
              className="flex items-center justify-between gap-3 rounded-sm bg-surface px-3 py-2"
            >
              <span className="type-body-sm flex min-w-0 items-center gap-2">
                {ok ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-success-text" aria-hidden />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-muted" aria-hidden />
                )}
                <span className={ok ? "text-muted line-through" : "font-semibold"}>
                  {STEP_TEXT[key]}
                </span>
                <span className="sr-only">{ok ? ": done" : ": to do"}</span>
              </span>
              {!ok &&
                (key === "email" ? (
                  <ResendVerificationButton className="type-body-sm shrink-0 text-brand-text" />
                ) : onAccount ? (
                  <ButtonLink href="/account" size="sm" variant="outline">
                    Add
                  </ButtonLink>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpen(STEP_TAB[key as keyof typeof STEP_TAB])}
                    className="type-body-sm h-9 shrink-0 rounded-md border border-brand-text px-3 font-bold text-brand-text hover:bg-brand-soft"
                  >
                    Add
                  </button>
                ))}
            </li>
          );
        })}
      </ol>
      {done === steps.length - 1 && (
        <p className="type-body-sm mt-3 flex items-center gap-1.5 text-ink">
          <PartyPopper className="h-4 w-4" aria-hidden />
          One step to go.
        </p>
      )}
    </section>
  );
}
