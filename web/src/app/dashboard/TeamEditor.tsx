"use client";
/**
 * Studio team manager (D-025): invite creators who are on PhotoSathi (they
 * must accept before appearing publicly) or list people who aren't, with
 * a link to their own page.
 */
import { CheckCircle2, CircleDashed, Search, Trash2, UserPlus, Users, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/Dialog";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Input,
  Loading,
  Select,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { TEAM_ROLE_LABEL } from "@/lib/format";
import type { CreatorProfile, Paginated, TeamMember, TeamRole } from "@/lib/types";

const STATUS = {
  invited: { tone: "warning", icon: CircleDashed, text: "Invite sent" },
  active: { tone: "success", icon: CheckCircle2, text: "On your profile" },
  declined: { tone: "danger", icon: XCircle, text: "Declined" },
  listed: { tone: "neutral", icon: Users, text: "Listed, not on PhotoSathi" },
} as const;

function RoleSelect({ value, onChange }: { value: TeamRole; onChange: (role: TeamRole) => void }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value as TeamRole)}>
      {Object.entries(TEAM_ROLE_LABEL).map(([role, label]) => (
        <option key={role} value={role}>
          {label}
        </option>
      ))}
    </Select>
  );
}

export function TeamEditor() {
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [mode, setMode] = useState<"invite" | "external">("invite");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CreatorProfile[]>([]);
  const [picked, setPicked] = useState<CreatorProfile | null>(null);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [role, setRole] = useState<TeamRole>("photographer");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<TeamMember | null>(null);

  const load = useCallback(() => {
    api<TeamMember[]>("/api/v1/creators/me/team/")
      .then(setMembers)
      .catch(() => setErrors({ form: "We couldn't load your team. Refresh to try again." }));
  }, []);
  useEffect(load, [load]);

  async function search(event: React.FormEvent) {
    event.preventDefault();
    const page = await api<Paginated<CreatorProfile>>(
      `/api/v1/creators/?kind=individual&q=${encodeURIComponent(query)}`,
    );
    setResults(page.results);
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api("/api/v1/creators/me/team/", {
        method: "POST",
        body: mode === "invite" ? { creator: picked?.id, role } : { name, link, role },
      });
      setPicked(null);
      setResults([]);
      setQuery("");
      setName("");
      setLink("");
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(member: TeamMember) {
    setRemoving(null);
    await api(`/api/v1/creators/me/team/${member.id}/`, { method: "DELETE" });
    load();
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <section className="min-w-0 space-y-4" aria-labelledby="team-list">
        <h2 id="team-list" className="type-h3">
          Your team
        </h2>
        <p className="type-body-sm text-muted">
          Creators you invite appear on your profile only after they accept.
        </p>
        {members === null && !errors.form && <Loading />}
        {members?.length === 0 && (
          <EmptyState
            icon={Users}
            title="No team members yet"
            text="Show clients who will shoot their event. Invite your photographers and cinematographers."
          />
        )}
        {members && members.length > 0 && (
          <ul className="divide-y divide-line rounded-md border border-line bg-surface">
            {members.map((member) => {
              const status = STATUS[member.status];
              return (
                <li key={member.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="type-body font-semibold">{member.display_name}</p>
                    <p className="type-body-sm text-muted">{TEAM_ROLE_LABEL[member.role]}</p>
                  </div>
                  <Badge tone={status.tone} icon={status.icon}>
                    {status.text}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    onClick={() => setRemoving(member)}
                  >
                    Remove
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Card className="space-y-4 lg:self-start">
        <h2 className="type-h3">Add a team member</h2>
        <div className="flex gap-1 rounded-sm bg-sunken p-1" role="tablist">
          {[
            ["invite", "On PhotoSathi"],
            ["external", "Not on PhotoSathi"],
          ].map(([value, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value as "invite" | "external")}
              className={`type-body-sm h-9 flex-1 rounded-[4px] font-semibold ${
                mode === value ? "bg-surface shadow-sm" : "text-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "invite" && !picked && (
          <form onSubmit={search} className="space-y-3">
            <Field label="Find a creator" hint="Search by name, city or specialty.">
              <div className="flex gap-2">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} />
                <Button type="submit" variant="secondary" icon={Search} aria-label="Search">
                  <span className="sr-only sm:not-sr-only">Search</span>
                </Button>
              </div>
            </Field>
            {results.length > 0 && (
              <ul className="divide-y divide-line rounded-sm border border-line">
                {results.map((creator) => (
                  <li key={creator.id}>
                    <button
                      type="button"
                      onClick={() => setPicked(creator)}
                      className="flex w-full items-center justify-between gap-2 p-3 text-left hover:bg-sunken"
                    >
                      <span>
                        <span className="type-body block font-semibold">
                          {creator.display_name}
                        </span>
                        <span className="type-body-sm text-muted">
                          {[creator.city, creator.district].filter(Boolean).join(", ")}
                        </span>
                      </span>
                      <UserPlus className="h-4 w-4 text-muted" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </form>
        )}

        {(mode === "external" || picked) && (
          <form onSubmit={add} className="space-y-4">
            {picked ? (
              <div className="type-body flex items-center justify-between rounded-sm bg-brand-soft px-3 py-2">
                <span>
                  Inviting <strong>{picked.display_name}</strong>
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setPicked(null)}>
                  Change
                </Button>
              </div>
            ) : (
              <>
                <Field label="Name" required error={errors.name}>
                  <Input
                    maxLength={120}
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Field
                  label="Link to their work"
                  hint="Optional. Instagram, website or YouTube (https://)."
                  error={errors.link}
                >
                  <Input type="url" value={link} onChange={(e) => setLink(e.target.value)} />
                </Field>
              </>
            )}
            <Field label="Role" error={errors.role}>
              <RoleSelect value={role} onChange={setRole} />
            </Field>
            <ErrorText message={errors.form ?? errors.creator} />
            <Button type="submit" icon={UserPlus} className="w-full" loading={busy}>
              {picked ? "Send invitation" : "Add to team"}
            </Button>
          </form>
        )}
      </Card>

      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.display_name ?? ""}?`}
        body="They're taken off your public team list. Bookings and payments with them aren't affected."
        confirmLabel="Remove from team"
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && remove(removing)}
      />
    </div>
  );
}
