"use client";
/**
 * Saved creators (D-038): the shortlist someone built with the heart
 * buttons, as normal search cards so they can compare or open them.
 */
import { Heart, MessageSquareQuote } from "lucide-react";
import { useEffect, useState } from "react";

import { CreatorCard, CreatorCardSkeletons } from "@/components/CreatorCard";
import { RequireUser } from "@/components/RequireUser";
import { ButtonLink, Container, EmptyState, ErrorText, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useFavourites } from "@/lib/favourites";
import type { CreatorProfile, User } from "@/lib/types";

function Saved({ user }: { user: User }) {
  const [creators, setCreators] = useState<CreatorProfile[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<CreatorProfile[]>("/api/v1/favourites/")
      .then(setCreators)
      .catch(() => setFailed(true));
  }, []);

  // Unsaving here empties the heart; the card goes on the next visit, so
  // an accidental tap is easy to undo.
  const shown = creators;
  useFavourites(user.id);

  return (
    <Container className="py-10">
      <PageHeader
        title="Saved creators"
        description="Your shortlist. Press the heart on any creator to add or remove them."
        actions={
          shown &&
          shown.length >= 2 &&
          (user.role === "client" || user.creator_kind === "studio") ? (
            <ButtonLink href="/quotes/new" icon={MessageSquareQuote}>
              Ask for prices
            </ButtonLink>
          ) : undefined
        }
      />
      <ErrorText
        message={failed ? "We couldn't load your saved creators. Refresh to try again." : null}
      />
      {!failed && shown === null && (
        <CreatorCardSkeletons count={3} label="Loading your saved creators…" />
      )}
      {shown?.length === 0 && (
        <EmptyState
          icon={Heart}
          title="Nothing saved yet"
          text="Press the heart on a creator's card or profile to keep them here."
          action={<ButtonLink href="/creators">Find creators</ButtonLink>}
        />
      )}
      {shown && shown.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((creator) => (
            <CreatorCard key={creator.id} creator={creator} />
          ))}
        </div>
      )}
    </Container>
  );
}

export default function SavedPage() {
  return <RequireUser>{(user) => <Saved user={user} />}</RequireUser>;
}
