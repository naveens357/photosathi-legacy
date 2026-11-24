"use client";
/**
 * "Suggest a team" on a project (D-077).
 *
 * The owner asks once; the API reads the project's brief, place, date and
 * budget, decides which roles the job needs (with the reason for each),
 * and picks creators who are free and fit. Each pick links to the
 * creator's profile with this project chosen, so hiring is still the
 * normal booking request (D-044): nothing is sent automatically.
 */
import { MapPin, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Avatar } from "@/components/Avatar";
import { Button, Card, ErrorText, Price } from "@/components/ui";
import { api } from "@/lib/api";
import type { TeamPlan } from "@/lib/assistant";
import type { Project } from "@/lib/types";

export function TeamSuggestions({ project }: { project: Project }) {
  const [plan, setPlan] = useState<TeamPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function suggest() {
    setBusy(true);
    setError(null);
    try {
      setPlan(
        await api<TeamPlan>("/api/v1/ai/team/", {
          method: "POST",
          body: { project: project.id },
        }),
      );
    } catch {
      setError("We couldn't suggest a team just now. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="type-h3 flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-brand-text" aria-hidden />
          Suggest a team
        </h2>
        <p className="type-body-sm mt-1 text-muted">
          PhotoSathi reads your brief, works out who the job needs, and picks creators who are free
          and fit your place and budget. You choose who to send a request to.
        </p>
      </div>
      <Button
        onClick={suggest}
        loading={busy}
        icon={Sparkles}
        variant={plan ? "outline" : "primary"}
      >
        {plan ? "Suggest again" : "Suggest a team"}
      </Button>
      <ErrorText message={error} />
      {plan && plan.roles.length === 0 && (
        // D-081: a brief with no shoot in it gets no guessed roles.
        <p className="type-body-sm text-muted">
          We couldn&apos;t tell from the brief who you need. Edit it to say what you want made, for
          example photos, a video, reels or drone shots, then try again.
        </p>
      )}
      {plan && (
        <div className="space-y-5">
          {plan.roles.map((role) => (
            <section key={role.role} aria-label={role.label} className="space-y-2">
              <div>
                <h3 className="type-h4">{role.label}</h3>
                <p className="type-body-sm text-muted">{role.why}</p>
              </div>
              {role.creators.length === 0 ? (
                <p className="type-body-sm text-muted">
                  No one free fits yet.{" "}
                  <Link
                    href={`/creators?service=${role.service}&project=${project.id}`}
                    className="font-semibold text-brand-text hover:underline"
                  >
                    Search all {role.label.toLowerCase()}s
                  </Link>
                </p>
              ) : (
                <ul className="divide-y divide-line rounded-sm border border-line">
                  {role.creators.map((creator) => (
                    <li key={creator.id}>
                      <Link
                        href={`/creators/${creator.id}?project=${project.id}`}
                        className="flex items-center gap-3 p-3 hover:bg-sunken"
                      >
                        <Avatar name={creator.display_name} src={creator.avatar} />
                        <span className="min-w-0 flex-1">
                          <span className="type-body block truncate font-semibold">
                            {creator.display_name}
                          </span>
                          <span className="type-body-sm flex items-center gap-1 text-muted">
                            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            {creator.district || "Nepal"}
                            {creator.reasons.length > 0 && ` · ${creator.reasons.join(" · ")}`}
                          </span>
                        </span>
                        <Price amount={creator.starting_price_npr} prefix="From" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          <p className="type-caption text-muted">
            {plan.engine === "ai"
              ? "Roles read with the help of an AI model; creators picked by PhotoSathi's matching."
              : "Roles read from your brief's words; creators picked by PhotoSathi's matching."}
          </p>
        </div>
      )}
    </Card>
  );
}
