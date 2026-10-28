"use client";
/**
 * "My studio": where a creator edits their profile, packages and
 * portfolio (README §3, MVP items 2-4).
 */
import Link from "next/link";
import { useEffect, useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import { Container } from "@/components/ui";
import { api } from "@/lib/api";
import type { Category, Choices, CreatorProfile } from "@/lib/types";

import { PackagesEditor } from "./PackagesEditor";
import { PortfolioEditor } from "./PortfolioEditor";
import { ProfileEditor } from "./ProfileEditor";

const TABS = ["Profile", "Packages", "Portfolio"] as const;

function Studio() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Profile");
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [choices, setChoices] = useState<Choices | null>(null);

  useEffect(() => {
    api<CreatorProfile>("/api/v1/creators/me/").then(setProfile);
    api<Category[]>("/api/v1/categories/").then(setCategories);
    api<Choices>("/api/v1/choices/").then(setChoices);
  }, []);

  if (!profile || !choices)
    return <Container className="py-16 text-center text-muted">Loading…</Container>;

  const incomplete = !profile.bio || !profile.district || profile.specialisations.length === 0;

  return (
    <Container className="py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My studio</h1>
          <p className="text-sm text-muted">What clients see on your public profile.</p>
        </div>
        <Link
          href={`/creators/${profile.id}`}
          className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-stone-50"
        >
          View public profile →
        </Link>
      </div>
      {incomplete && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Add a bio, district and at least one specialisation so clients can find you in search.
        </p>
      )}
      <div className="mb-6 flex gap-2 border-b border-line">
        {TABS.map((name) => (
          <button
            key={name}
            onClick={() => setTab(name)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === name
                ? "border-brand-500 text-brand-600"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {name}
          </button>
        ))}
      </div>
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
    </Container>
  );
}

export default function DashboardPage() {
  return <RequireUser role="creator">{() => <Studio />}</RequireUser>;
}
