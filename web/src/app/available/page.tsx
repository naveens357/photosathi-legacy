"use client";
/**
 * Who's free (D-068): pick one or more days on a calendar and see which
 * freelancers (or studios) are free on all of them, the same rule as a
 * booking: not marked busy and no confirmed booking that day.
 *
 * Studios use it to find crew for a job; clients to see who can take a
 * wedding of several days. The picked days are carried to each profile's
 * booking form, so opening a creator and pressing "Request a booking"
 * already has the days filled in.
 */
import { CalendarSearch } from "lucide-react";
import { useEffect, useState } from "react";

import { CreatorCard, CreatorCardSkeletons } from "@/components/CreatorCard";
import { DatePicker } from "@/components/DatePicker";
import { Card, Container, EmptyState, ErrorText, Field, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDays } from "@/lib/nepaliDate";
import { MAX_BOOKING_DAYS, setPickedDates } from "@/lib/pickedDates";
import type { Category, Choices, CreatorProfile, Paginated } from "@/lib/types";

export default function WhoIsFreePage() {
  const [days, setDays] = useState<string[]>([]);
  const [kind, setKind] = useState("individual");
  const [category, setCategory] = useState("");
  const [district, setDistrict] = useState("");
  const [service, setService] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [results, setResults] = useState<Paginated<CreatorProfile> | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<Category[]>("/api/v1/categories/")
      .then(setCategories)
      .catch(() => {});
    api<Choices>("/api/v1/choices/")
      .then(setChoices)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (days.length === 0) {
      setResults(null);
      return;
    }
    const params = new URLSearchParams(
      Object.entries({ available_on: days.join(","), kind, category, district, service }).filter(
        ([, value]) => value,
      ),
    );
    let stale = false;
    setLoading(true);
    setFailed(false);
    api<Paginated<CreatorProfile>>(`/api/v1/creators/?${params}`)
      .then((data) => {
        if (stale) return;
        setResults(data);
        // Their booking forms open with these days already picked.
        data.results.forEach((creator) => setPickedDates(creator.id, days));
      })
      .catch(() => !stale && setFailed(true))
      .finally(() => !stale && setLoading(false));
    return () => {
      stale = true;
    };
  }, [days, kind, category, district, service]);

  function toggle(iso: string) {
    setDays((current) =>
      (current.includes(iso) ? current.filter((d) => d !== iso) : [...current, iso]).sort(),
    );
  }

  return (
    <Container className="py-10">
      <PageHeader
        title="Who's free?"
        description="Pick the days of your shoot to see who can take all of them."
      />
      <div className="grid items-start gap-8 lg:grid-cols-[340px_1fr]">
        <Card className="space-y-5 lg:sticky lg:top-[calc(var(--header-h,72px)+1rem)]">
          <DatePicker
            label="Shoot days"
            value={days}
            onToggle={toggle}
            onClear={() => setDays([])}
            max={MAX_BOOKING_DAYS}
          />
          <Field label="Who">
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="individual">Freelancers</option>
              <option value="studio">Studios</option>
              <option value="">Freelancers and studios</option>
            </Select>
          </Field>
          <Field label="Service">
            <Select value={service} onChange={(e) => setService(e.target.value)}>
              <option value="">Any service</option>
              <option value="photo">Photographers</option>
              <option value="video">Cinematographers</option>
              <option value="content">Content creators and influencers</option>
              <option value="editing">Editors</option>
            </Select>
          </Field>
          <Field label="Shoot type">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All shoot types</option>
              {categories.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="District">
            <Select value={district} onChange={(e) => setDistrict(e.target.value)}>
              <option value="">Anywhere in Nepal</option>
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
        </Card>

        <section aria-live="polite" aria-busy={loading} className="min-w-0">
          <ErrorText
            message={failed ? "We couldn't check who's free. Try again in a moment." : null}
          />
          {days.length === 0 ? (
            <EmptyState
              icon={CalendarSearch}
              title="Pick your shoot days"
              text="Tap one day, or several for a longer job, and the people free on all of them appear here."
            />
          ) : loading && !results ? (
            <CreatorCardSkeletons count={3} label="Checking who's free…" />
          ) : results && results.count === 0 ? (
            <EmptyState
              icon={CalendarSearch}
              title="Nobody matching is free on all those days"
              text="Try fewer days, another district or any service."
            />
          ) : results ? (
            <>
              <p className="type-body mb-4">
                <strong>{results.count}</strong> free on {formatDays(days)}
              </p>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {results.results.map((creator) => (
                  <CreatorCard key={creator.id} creator={creator} />
                ))}
              </div>
            </>
          ) : null}
        </section>
      </div>
    </Container>
  );
}
