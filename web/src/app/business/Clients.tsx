"use client";
/**
 * Clients (D-079): everyone the business has worked for or is talking to,
 * with how many jobs they've had and what they've spent. PhotoSathi
 * clients appear by themselves; others are added here or from outside
 * jobs. Also where automatic follow-ups are switched on or off.
 */
import { Plus, Search, Users } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";

import {
  Badge,
  Card,
  Checkbox,
  EmptyState,
  ErrorText,
  Field,
  Input,
  Loading,
  Button,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import type { Client, FollowUpSettings } from "@/lib/business";
import { formatDate } from "@/lib/format";
import type { Paginated } from "@/lib/types";
import { useApiData } from "@/lib/useApiData";

import { money, Table } from "./bits";

function NewClient({ onSaved }: { onSaved: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    try {
      await api("/api/v1/business/clients/", { method: "POST", body: { name, phone, email } });
      setName("");
      setPhone("");
      setEmail("");
      onSaved();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  return (
    <form
      onSubmit={submit}
      className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1.5fr_auto]"
    >
      <Field label="Name" error={errors.name}>
        <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
      </Field>
      <Field label="Phone" error={errors.phone}>
        <Input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
          maxLength={30}
        />
      </Field>
      <Field label="Email" error={errors.email}>
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Button type="submit" icon={Plus}>
        Add client
      </Button>
      <div className="sm:col-span-2 lg:col-span-4">
        <ErrorText message={errors.form} />
      </div>
    </form>
  );
}

/** Switch the automatic follow-ups on or off. */
function FollowUps() {
  const settings = useApiData<FollowUpSettings>("/api/v1/business/follow-ups/");

  async function toggle(key: keyof FollowUpSettings, value: boolean) {
    if (!settings.data) return;
    const next = { ...settings.data, [key]: value };
    settings.setData(next);
    await api("/api/v1/business/follow-ups/", { method: "PUT", body: next }).catch(() =>
      settings.reload(),
    );
  }

  if (!settings.data) return null;
  return (
    <Card className="space-y-3">
      <h2 className="type-h3">Automatic follow-ups</h2>
      <p className="type-body-sm text-muted">
        PhotoSathi checks every hour. Clients who booked here get the review reminder in the app;
        for everything else you get a follow-up task, so you decide what to say.
      </p>
      <Checkbox
        label="Ask for a review two days after a job is completed"
        checked={settings.data.review_requests}
        onChange={(e) => toggle("review_requests", e.target.checked)}
      />
      <Checkbox
        label="Remind me two weeks before a wedding, engagement or pasni anniversary, to send an offer"
        checked={settings.data.anniversaries}
        onChange={(e) => toggle("anniversaries", e.target.checked)}
      />
      <Checkbox
        label="Remind me to check in with clients who haven't had a shoot in almost a year"
        checked={settings.data.checkins}
        onChange={(e) => toggle("checkins", e.target.checked)}
      />
    </Card>
  );
}

export function Clients() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState("");
  const params = new URLSearchParams({
    ...(search && { q: search }),
    ...(tag && { tag }),
  }).toString();
  const clients = useApiData<Paginated<Client>>(
    `/api/v1/business/clients/${params ? `?${params}` : ""}`,
  );

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="type-h3 mb-4">Add a client</h2>
        <NewClient onSaved={clients.reload} />
      </Card>
      <form
        role="search"
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(query.trim());
        }}
      >
        <Field label="Find a client">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, phone or email"
          />
        </Field>
        <Button type="submit" variant="secondary" icon={Search}>
          Search
        </Button>
        {tag && (
          <Button variant="ghost" onClick={() => setTag("")}>
            Clear tag “{tag}”
          </Button>
        )}
      </form>
      <ErrorText message={clients.error} />
      {!clients.data ? (
        <Loading />
      ) : clients.data.results.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No clients yet"
          text="People who book you on PhotoSathi appear here by themselves. Add clients you work with outside the app."
        />
      ) : (
        <Table head={["Client", "Tags", "Jobs", "Spent", "Last shoot"]}>
          {clients.data.results.map((client) => (
            <tr key={client.id}>
              <td className="px-3 py-2">
                <Link
                  href={`/business/clients/${client.id}`}
                  className="font-semibold text-brand-text hover:underline"
                >
                  {client.name}
                </Link>
                <span className="block text-muted">{client.phone || client.email}</span>
              </td>
              <td className="px-3 py-2">
                <span className="flex flex-wrap gap-1">
                  {client.on_photosathi && <Badge tone="brand">PhotoSathi</Badge>}
                  {client.stats.repeat && <Badge tone="success">Repeat client</Badge>}
                  {client.tags.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTag(t)}
                      aria-label={`Show clients tagged ${t}`}
                    >
                      <Badge>{t}</Badge>
                    </button>
                  ))}
                </span>
              </td>
              <td className="px-3 py-2 tabular-nums">{client.stats.jobs}</td>
              <td className="px-3 py-2 tabular-nums">{money(client.stats.total_spend)}</td>
              <td className="px-3 py-2">
                {client.stats.last_shoot ? formatDate(client.stats.last_shoot) : "-"}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <FollowUps />
    </div>
  );
}
