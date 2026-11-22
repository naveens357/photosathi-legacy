"use client";
/**
 * Creator recommendations (D-077).
 *
 * - SimilarCreators: on a profile, creators like this one.
 * - ForYou: on the home page, picks from the person's saved and booked
 *   creators; hidden for visitors who aren't signed in.
 *
 * The API scores and explains each pick; every card shows why it was
 * suggested, so a recommendation is never a mystery.
 */
import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import type { SuggestedCreator } from "@/lib/assistant";
import { useAuth } from "@/lib/auth";

import { CreatorCard, CreatorCardSkeletons } from "./CreatorCard";
import { Container } from "./ui";

function Grid({ creators }: { creators: SuggestedCreator[] }) {
  return (
    <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {creators.map((creator) => (
        <li key={creator.id}>
          <CreatorCard creator={creator} reasons={creator.reasons} />
        </li>
      ))}
    </ul>
  );
}

/** "Similar creators" under a profile; nothing when there are none. */
export function SimilarCreators({ creatorId }: { creatorId: number }) {
  const [creators, setCreators] = useState<SuggestedCreator[] | null>(null);

  useEffect(() => {
    api<SuggestedCreator[]>(`/api/v1/creators/${creatorId}/similar/`)
      .then(setCreators)
      .catch(() => setCreators([]));
  }, [creatorId]);

  if (creators === null) return <CreatorCardSkeletons count={3} label="Loading similar creators" />;
  if (creators.length === 0) return null;
  return (
    <section aria-labelledby="similar-heading" className="border-t border-line pt-8">
      <h2 id="similar-heading" className="type-h2 flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-brand-text" aria-hidden />
        Similar creators
      </h2>
      <p className="type-body-sm mt-1 text-muted">
        Matched on shoot types, place, price and services.
      </p>
      <Grid creators={creators.slice(0, 4)} />
    </section>
  );
}

/** "Recommended for you" on the home page, for signed-in people. */
export function ForYou() {
  const { user } = useAuth();
  const [data, setData] = useState<{
    basis: "history" | "popular";
    results: SuggestedCreator[];
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    api<{ basis: "history" | "popular"; results: SuggestedCreator[] }>("/api/v1/ai/for-you/")
      .then(setData)
      .catch(() => setData(null));
  }, [user]);

  if (!user || !data || data.results.length === 0) return null;
  return (
    <Container className="pt-14">
      <section aria-labelledby="for-you-heading">
        <p className="type-eyebrow mb-2 flex items-center gap-1.5 text-brand-text">
          <Sparkles className="h-4 w-4" aria-hidden />
          Picked for you
        </p>
        <h2 id="for-you-heading" className="type-h2">
          {data.basis === "history" ? "Recommended for you" : "Top rated to start with"}
        </h2>
        <p className="type-body mt-1 text-muted">
          {data.basis === "history"
            ? "Based on the creators you saved and booked."
            : "Save or book creators and we'll suggest others like them."}
        </p>
        <Grid creators={data.results.slice(0, 4)} />
      </section>
    </Container>
  );
}
