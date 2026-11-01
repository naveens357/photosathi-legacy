"use client";
/**
 * Ask for prices (D-063): one brief sent to two or three creators at
 * once. Opened from Compare (`?creators=4,9`) or Saved; the person can
 * tick up to three from those creators and their saved list.
 *
 * Each creator gets a normal booking request with the budget as the
 * offer and answers with their own price. Prices are compared on
 * /quotes, where accepting one cancels the rest.
 */
import { Send } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { RequireUser } from "@/components/RequireUser";
import {
  Button,
  Card,
  Container,
  ErrorText,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";
import { api, ApiError, fieldErrors } from "@/lib/api";
import { clearDraft, useDraft } from "@/lib/draft";
import { tomorrowISO } from "@/lib/format";
import { formatBS } from "@/lib/nepaliDate";
import type { Choices, CreatorProfile, User } from "@/lib/types";

const MAX_CREATORS = 3;

function QuoteForm({ user }: { user: User }) {
  const router = useRouter();
  const preset = (useSearchParams().get("creators") ?? "")
    .split(",")
    .map(Number)
    .filter((id) => id > 0);
  const [options, setOptions] = useState<CreatorProfile[] | null>(null);
  const [chosen, setChosen] = useState<number[]>(preset.slice(0, MAX_CREATORS));
  const [choices, setChoices] = useState<Choices | null>(null);
  const [eventDate, setEventDate] = useState("");
  const [district, setDistrict] = useState("Kathmandu");
  const [location, setLocation] = useState("");
  const [details, setDetails] = useState("");
  const [budget, setBudget] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [creatorErrors, setCreatorErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // D-065: keep the brief if the page is closed before sending.
  useDraft("quote", { eventDate, district, location, details, budget }, (saved) => {
    setEventDate(saved.eventDate ?? "");
    setDistrict(saved.district || "Kathmandu");
    setLocation(saved.location ?? "");
    setDetails(saved.details ?? "");
    setBudget(saved.budget ?? "");
  });

  // The creators to choose from: the ones passed in, then the saved list.
  useEffect(() => {
    const passed = preset.map((id) =>
      api<CreatorProfile>(`/api/v1/creators/${id}/`).catch(() => null),
    );
    Promise.all([
      Promise.all(passed),
      api<CreatorProfile[]>("/api/v1/favourites/").catch(() => []),
    ]).then(([fromLink, saved]) => {
      const all = [...fromLink.filter((c): c is CreatorProfile => c !== null), ...saved];
      setOptions(all.filter((c, i) => all.findIndex((x) => x.id === c.id) === i));
    });
    api<Choices>("/api/v1/choices/")
      .then(setChoices)
      .catch(() => {});
    // Only on first load: the link's creators don't change afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle(id: number) {
    setChosen((current) =>
      current.includes(id)
        ? current.filter((x) => x !== id)
        : current.length < MAX_CREATORS
          ? [...current, id]
          : current,
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    setCreatorErrors({});
    try {
      await api("/api/v1/quotes/", {
        method: "POST",
        body: {
          creators: chosen,
          event_date: eventDate,
          event_district: district,
          event_location: location,
          details,
          budget_npr: Number(budget),
        },
      });
      clearDraft("quote");
      router.push("/quotes");
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.data &&
        typeof err.data === "object" &&
        "creators" in err.data
      ) {
        const perCreator = (err.data as { creators: unknown }).creators;
        if (perCreator && typeof perCreator === "object" && !Array.isArray(perCreator)) {
          setCreatorErrors(perCreator as Record<string, string>);
        }
      }
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  if (user.role !== "client" && user.creator_kind !== "studio") {
    return (
      <Container className="py-10">
        <PageHeader title="Ask for prices" />
        <p className="type-body text-muted">
          Only clients and studios can ask creators for prices.
        </p>
      </Container>
    );
  }

  return (
    <Container className="py-10">
      <PageHeader
        title="Ask for prices"
        description="Send one brief to two or three creators. Each replies with their price; you pick one and the others are told politely."
      />
      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card className="space-y-4">
          <h2 className="type-h3">Your shoot</h2>
          <Field
            label="Shoot date"
            required
            error={errors.event_date}
            hint={formatBS(eventDate) || undefined}
          >
            <Input
              type="date"
              required
              min={tomorrowISO()}
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
          </Field>
          <Field label="District" required error={errors.event_district}>
            <Select value={district} onChange={(e) => setDistrict(e.target.value)}>
              {choices &&
                Object.entries(choices.districts).map(([province, districts]) => (
                  <optgroup key={province} label={`${province} Province`}>
                    {districts.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </optgroup>
                ))}
            </Select>
          </Field>
          <Field label="Venue or address" required error={errors.event_location}>
            <Input
              required
              maxLength={200}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </Field>
          <Field
            label="Your budget in NPR"
            required
            hint="Sent as your offer. Creators answer with their own price."
            error={errors.budget_npr}
          >
            <Input
              type="number"
              required
              min={1}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </Field>
          <Field label="What do you need?" hint="Hours, guests, photos or video, anything special.">
            <Textarea
              rows={4}
              maxLength={2000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </Field>
        </Card>

        <Card className="space-y-4">
          <div>
            <h2 className="type-h3">Send to</h2>
            <p className="type-body-sm text-muted">
              Choose two or three ({chosen.length}/{MAX_CREATORS} chosen).
            </p>
          </div>
          {options === null && <p className="type-body-sm text-muted">Loading creators…</p>}
          {options?.length === 0 && (
            <p className="type-body-sm text-muted">
              Save creators with the heart, or press Compare on two, then come back here.
            </p>
          )}
          <ul className="space-y-2">
            {options?.map((creator) => {
              const on = chosen.includes(creator.id);
              const problem = creatorErrors[String(creator.id)];
              return (
                <li key={creator.id}>
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 ${
                      on ? "border-brand bg-brand-soft" : "border-line hover:bg-sunken"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!on && chosen.length >= MAX_CREATORS}
                      onChange={() => toggle(creator.id)}
                      className="h-5 w-5 accent-[var(--brand)]"
                    />
                    <Avatar name={creator.display_name} src={creator.avatar} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="type-body block truncate font-semibold">
                        {creator.display_name}
                      </span>
                      <span className="type-body-sm text-muted">
                        {creator.city || creator.district}
                      </span>
                    </span>
                  </label>
                  {problem && <p className="type-body-sm mt-1 text-danger-text">{problem}</p>}
                </li>
              );
            })}
          </ul>
          <ErrorText
            message={
              Object.keys(creatorErrors).length > 0
                ? "One of the creators can't take this request. See the note under their name."
                : (errors.creators ?? errors.form)
            }
          />
          <Button
            type="submit"
            icon={Send}
            loading={busy}
            disabled={chosen.length < 2}
            className="w-full"
          >
            Send to {chosen.length} creator{chosen.length === 1 ? "" : "s"}
          </Button>
        </Card>
      </form>
    </Container>
  );
}

export default function NewQuotePage() {
  return (
    <Suspense>
      <RequireUser>{(user) => <QuoteForm user={user} />}</RequireUser>
    </Suspense>
  );
}
