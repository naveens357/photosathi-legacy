"use client";
/**
 * Studio invitations for an individual creator (D-025): accept to appear
 * on the studio's team, or decline. Accepting also lists the studio on
 * the creator's own profile.
 */
import { Building2, Check, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Badge, Button, EmptyState, ErrorText, Loading } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { formatDate, TEAM_ROLE_LABEL } from "@/lib/format";
import type { Invitation } from "@/lib/types";

export function InvitationsPanel() {
  const [items, setItems] = useState<Invitation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<Invitation[]>("/api/v1/creators/me/invitations/")
      .then(setItems)
      .catch(() => setError("We couldn't load your invitations. Refresh to try again."));
  }, []);
  useEffect(load, [load]);

  async function answer(id: number, choice: "accept" | "decline") {
    setError(null);
    try {
      await api(`/api/v1/creators/me/invitations/${id}/${choice}/`, { method: "POST" });
      load();
    } catch (err) {
      setError(fieldErrors(err).form ?? "That didn't work. Please try again.");
    }
  }

  if (items === null && !error) return <Loading />;
  return (
    <section className="space-y-4" aria-labelledby="studios-heading">
      <h2 id="studios-heading" className="type-h3">
        Studios you work with
      </h2>
      <ErrorText message={error} />
      {items?.length === 0 && (
        <EmptyState
          icon={Building2}
          title="No studio invitations"
          text="When a studio adds you to its team, the invitation appears here."
        />
      )}
      {items && items.length > 0 && (
        <ul className="divide-y divide-line rounded-md border border-line bg-surface">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
              <div className="min-w-0 flex-1 basis-56">
                <Link
                  href={`/creators/${item.studio_id}`}
                  className="type-body font-semibold text-brand-text hover:underline"
                >
                  {item.studio_name}
                </Link>
                <p className="type-body-sm text-muted">
                  As {TEAM_ROLE_LABEL[item.role].toLowerCase()} · invited{" "}
                  {formatDate(item.created_at)}
                </p>
              </div>
              {item.status === "invited" ? (
                <div className="flex gap-2">
                  <Button size="sm" icon={Check} onClick={() => answer(item.id, "accept")}>
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={X}
                    onClick={() => answer(item.id, "decline")}
                  >
                    Decline
                  </Button>
                </div>
              ) : item.status === "active" ? (
                <div className="flex items-center gap-2">
                  <Badge tone="success">On their team</Badge>
                  <Button size="sm" variant="ghost" onClick={() => answer(item.id, "decline")}>
                    Leave team
                  </Button>
                </div>
              ) : (
                <Badge>Declined</Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
