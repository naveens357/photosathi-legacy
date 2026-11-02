/**
 * Who's free (D-068), the app version of the website's /available: pick
 * one or more days and see the freelancers (or studios) free on all of
 * them. The days carry over to each creator's booking form.
 */
import { Stack } from "expo-router";
import { useEffect, useState } from "react";

import { CreatorCard } from "@/components/CreatorCard";
import { DatePicker } from "@/components/DatePicker";
import { Card, Chips, Empty, ErrorText, Loading, Screen, T } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDays } from "@/lib/nepaliDate";
import { MAX_BOOKING_DAYS, setPickedDates } from "@/lib/pickedDates";
import type { CreatorProfile, Paginated } from "@/lib/types";

const KINDS = [
  { value: "individual", label: "Freelancers" },
  { value: "studio", label: "Studios" },
  { value: "", label: "Both" },
];
const SERVICES = [
  { value: "", label: "Any service" },
  { value: "photo", label: "Photo" },
  { value: "video", label: "Video" },
  { value: "content", label: "Content" },
  { value: "editing", label: "Editing" },
  { value: "drone", label: "Drone" },
];

export default function WhoIsFreeScreen() {
  const [days, setDays] = useState<string[]>([]);
  const [kind, setKind] = useState("individual");
  const [service, setService] = useState("");
  // Results are kept with the search they answer, so changing a filter
  // shows "checking" instead of the old list, without resetting state.
  const key = days.length
    ? new URLSearchParams(
        Object.entries({ available_on: days.join(","), kind, service }).filter(([, value]) => value),
      ).toString()
    : "";
  const [answer, setAnswer] = useState<{ key: string; data?: Paginated<CreatorProfile>; failed?: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (!key) return;
    let stale = false;
    api<Paginated<CreatorProfile>>(`/api/v1/creators/?${key}`)
      .then((data) => {
        if (stale) return;
        setAnswer({ key, data });
        // Their booking forms open with these days already picked.
        const picked = new URLSearchParams(key).get("available_on")?.split(",") ?? [];
        data.results.forEach((creator) => setPickedDates(creator.id, picked));
      })
      .catch(() => !stale && setAnswer({ key, failed: true }));
    return () => {
      stale = true;
    };
  }, [key]);

  const current = answer?.key === key ? answer : null;
  const results = current?.data ?? null;
  const failed = Boolean(current?.failed);
  const loading = Boolean(key) && !current;

  function toggle(iso: string) {
    setDays((current) => (current.includes(iso) ? current.filter((d) => d !== iso) : [...current, iso]).sort());
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Who's free?" }} />
      <T tone="muted">Pick the days of your shoot to see who can take all of them.</T>
      <Card>
        <DatePicker value={days} onToggle={toggle} onClear={() => setDays([])} max={MAX_BOOKING_DAYS} />
      </Card>
      <Chips options={KINDS} value={kind} onChange={setKind} />
      <Chips options={SERVICES} value={service} onChange={setService} />
      <ErrorText message={failed ? "We couldn't check who's free. Try again in a moment." : null} />
      {days.length === 0 ? (
        <Empty icon="calendar" title="Pick your shoot days" text="The people free on all of them appear here." />
      ) : loading && !results ? (
        <Loading label="Checking who's free…" />
      ) : results && results.count === 0 ? (
        <Empty icon="calendar" title="Nobody matching is free" text="Try fewer days or any service." />
      ) : results ? (
        <>
          <T>
            <T bold>{results.count}</T> free on {formatDays(days)}
          </T>
          {results.results.map((creator) => (
            <CreatorCard key={creator.id} creator={creator} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}
