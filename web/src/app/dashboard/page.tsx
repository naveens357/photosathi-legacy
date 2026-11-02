"use client";
/**
 * "My studio": where a creator edits their profile, packages and
 * portfolio (README §3, MVP items 2-4).
 */
import { ExternalLink, WifiOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { AccountSettings } from "@/components/AccountSettings";
import { AvatarEditor } from "@/components/AvatarEditor";
import { RequireUser } from "@/components/RequireUser";
import {
  Button,
  ButtonLink,
  Card,
  Container,
  EmptyState,
  Loading,
  PageHeader,
} from "@/components/ui";
import { api } from "@/lib/api";
import { useSetup } from "@/lib/setup";
import type { Category, Choices, CreatorProfile, User } from "@/lib/types";

import { AvailabilityEditor } from "./AvailabilityEditor";
import { InvitationsPanel } from "./InvitationsPanel";
import { PackagesEditor } from "./PackagesEditor";
import { ProfileOverview } from "./ProfileOverview";
import { PortfolioEditor } from "./PortfolioEditor";
import { ProfileEditor } from "./ProfileEditor";
import { SetupChecklist } from "./SetupChecklist";
import { TeamEditor } from "./TeamEditor";

const TABS = [
  "Overview",
  "Profile",
  "Packages",
  "Portfolio",
  "Availability",
  "Team",
  "Studios",
  "Account",
] as const;
type Tab = (typeof TABS)[number];

function Studio({ user }: { user: User }) {
  // D-069: the Upwork-style overview first; its buttons open the other tabs.
  const [tab, setTab] = useState<Tab>("Overview");
  // Notifications link to a tab, e.g. ?tab=Studios for an invitation (D-060).
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab");
    if (wanted && TABS.includes(wanted as Tab)) setTab(wanted as Tab);
  }, []);
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [failed, setFailed] = useState(false);
  // Checklist (D-045): re-read on tab change and every 4 s until listed.
  const { setup } = useSetup(true, tab, 4000);

  const load = useCallback(() => {
    setFailed(false);
    Promise.all([
      api<CreatorProfile>("/api/v1/creators/me/"),
      api<Category[]>("/api/v1/categories/"),
      api<Choices>("/api/v1/choices/"),
    ])
      .then(([me, cats, lists]) => {
        setProfile(me);
        setCategories(cats);
        setChoices(lists);
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) {
    return (
      <Container className="py-16">
        <EmptyState
          icon={WifiOff}
          title="We couldn't load your studio"
          text="Check your connection and try again. Nothing you saved earlier is lost."
          action={<Button onClick={load}>Try again</Button>}
        />
      </Container>
    );
  }
  if (!profile || !choices) return <Loading />;

  // Studios manage a team; individuals see the studios that invited them.
  const tabs: Tab[] = [
    "Overview",
    "Profile",
    "Packages",
    "Portfolio",
    "Availability",
    profile.kind === "studio" ? "Team" : "Studios",
    // D-071: picture, name and password live here too: one page for creators.
    "Account",
  ];

  return (
    <Container className="py-8">
      <PageHeader
        title="My studio"
        description="Everything here appears on your public profile."
        actions={
          setup?.listed && (
            <ButtonLink href={`/creators/${profile.id}`} variant="secondary" icon={ExternalLink}>
              View public profile
            </ButtonLink>
          )
        }
      />
      {/* Required setup before being listed (D-045). */}
      {setup && (
        <div className="mb-6">
          <SetupChecklist
            setup={setup}
            isStudio={profile.kind === "studio"}
            profileId={profile.id}
            onOpen={setTab}
          />
        </div>
      )}
      <div
        className="mb-8 flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--line)]"
        role="tablist"
      >
        {tabs.map((name) => (
          <button
            key={name}
            role="tab"
            aria-selected={tab === name}
            onClick={() => setTab(name)}
            className={`type-body h-11 shrink-0 border-b-2 px-4 font-semibold ${
              tab === name
                ? "border-brand text-brand-text"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "Overview" && (
          <ProfileOverview
            profile={profile}
            choices={choices}
            listed={Boolean(setup?.listed)}
            onOpen={setTab}
          />
        )}
        {tab === "Profile" && (
          <Card className="mb-6">
            <AvatarEditor />
          </Card>
        )}
        {tab === "Profile" && (
          <ProfileEditor
            profile={profile}
            categories={categories}
            choices={choices}
            onSaved={setProfile}
          />
        )}
        {tab === "Packages" && <PackagesEditor categories={categories} choices={choices} />}
        {tab === "Portfolio" && <PortfolioEditor categories={categories} />}
        {tab === "Availability" && <AvailabilityEditor creatorId={profile.id} />}
        {tab === "Team" && <TeamEditor />}
        {tab === "Studios" && <InvitationsPanel />}
        {tab === "Account" && <AccountSettings user={user} />}
      </div>
    </Container>
  );
}

export default function DashboardPage() {
  return <RequireUser role="creator">{(user) => <Studio user={user} />}</RequireUser>;
}
