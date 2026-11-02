/**
 * Discover: search and filter creators and studios (README §3, MVP item 5).
 * All filtering is done by the API, exactly as on the website. Links from
 * the Helper (D-036) open this tab with filters in the URL; district and
 * budget filters from there show as a removable note. A project's "Hire
 * for this project" opens it with `?project=ID` (D-044); the cards then
 * pass that project on to the creator's booking form.
 */
import { useLocalSearchParams, router } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, RefreshControl, ScrollView, View } from "react-native";

import { CompareBar } from "@/components/Shortlist";

import { CreatorCard, CreatorCardSkeletons } from "@/components/CreatorCard";
import { Button, Chips, Empty, ErrorText, Field, T } from "@/components/ui";
import { api } from "@/lib/api";
import { formatNPR } from "@/lib/format";
import { formatBS } from "@/lib/nepaliDate";
import { space, usePalette } from "@/lib/theme";
import type { Category, CreatorProfile, Paginated } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const KINDS = [
  { value: "", label: "All" },
  { value: "individual", label: "Creators" },
  { value: "studio", label: "Studios" },
  { value: "influencer", label: "Influencers" },
];
const SERVICES = [
  { value: "", label: "Any service" },
  { value: "photo", label: "Photo" },
  { value: "video", label: "Video" },
  // Content creators / influencers and editors (D-043).
  { value: "content", label: "Content" },
  { value: "editing", label: "Editing" },
  { value: "drone", label: "Drone" },
];
const SORTS = [
  { value: "", label: "Newest" },
  { value: "rating", label: "Top rated" },
  { value: "price_low", label: "Lowest price" },
  { value: "followers", label: "Most followers" },
];

type LinkParams = Partial<Record<"q" | "category" | "kind" | "service" | "ordering" | "district" | "max_price" | "available_on" | "niche" | "project", string>>;

export default function Discover() {
  const c = usePalette();
  const link = useLocalSearchParams<LinkParams>();
  const [query, setQuery] = useState(link.q ?? "");
  const [submitted, setSubmitted] = useState(link.q ?? "");
  const [category, setCategory] = useState(link.category ?? "");
  const [kind, setKind] = useState(link.kind ?? "");
  const [service, setService] = useState(link.service ?? "");
  // D-070: influencer niche, used only with the Content service.
  const [niche, setNiche] = useState(link.niche ?? "");
  const [niches, setNiches] = useState<{ value: string; label: string }[]>([]);
  const [ordering, setOrdering] = useState(link.ordering ?? "");
  const [district, setDistrict] = useState(link.district ?? "");
  const [maxPrice, setMaxPrice] = useState(link.max_price ?? "");
  // "Free on" (D-061): typed as YYYY-MM-DD, searched once it is a full date.
  const [freeOnText, setFreeOnText] = useState(link.available_on ?? "");
  const freeOn = /^\d{4}-\d{2}-\d{2}$/.test(freeOnText) && formatBS(freeOnText) ? freeOnText : "";
  // The project being hired for (D-044); not a search filter.
  const [project, setProject] = useState(link.project ?? "");

  // A new Helper link replaces the filters (reset during render, as React
  // recommends for state that follows a prop).
  const linkKey = JSON.stringify(link);
  const [seenLink, setSeenLink] = useState(linkKey);
  if (linkKey !== seenLink) {
    setSeenLink(linkKey);
    setQuery(link.q ?? "");
    setSubmitted(link.q ?? "");
    setCategory(link.category ?? "");
    setKind(link.kind ?? "");
    setService(link.service ?? "");
    setNiche(link.niche ?? "");
    setOrdering(link.ordering ?? "");
    setDistrict(link.district ?? "");
    setMaxPrice(link.max_price ?? "");
    setFreeOnText(link.available_on ?? "");
    setProject(link.project ?? "");
  }
  const [categories, setCategories] = useState<Category[]>([]);
  const params = new URLSearchParams(
    Object.entries({
      q: submitted,
      category,
      kind,
      service,
      ordering,
      district,
      max_price: maxPrice,
      available_on: freeOn,
      niche: service === "content" || kind === "influencer" ? niche : "",
    }).filter(([, v]) => v),
  ).toString();
  const first = useApi<Paginated<CreatorProfile>>(`/api/v1/creators/?${params}`);
  // Later pages, remembered per search so a new search starts afresh.
  const [more, setMore] = useState<{ key: string; items: CreatorProfile[]; next: string | null }>({
    key: "",
    items: [],
    next: null,
  });
  const extra = more.key === params ? more : null;
  const results = [...(first.data?.results ?? []), ...(extra?.items ?? [])];
  const next = extra ? extra.next : (first.data?.next ?? null);
  const loading = first.loading;
  const error = first.error && "We couldn't load creators. Pull down to try again.";

  useEffect(() => {
    api<Category[]>("/api/v1/categories/").then(setCategories).catch(() => {});
    api<{ niches: { value: string; label: string }[] }>("/api/v1/choices/")
      .then((c) => setNiches(c.niches))
      .catch(() => {});
  }, []);

  async function loadMore() {
    if (!next) return;
    const url = new URL(next);
    const page = await api<Paginated<CreatorProfile>>(url.pathname + url.search);
    setMore({ key: params, items: [...(extra?.items ?? []), ...page.results], next: page.next });
  }

  const header = (
    <View style={{ gap: space.md, paddingBottom: space.md }}>
      {project ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
          <T variant="small" bold style={{ flex: 1 }}>
            Hiring for your project: open a profile to send the request.
          </T>
          <Button title="Stop" variant="ghost" onPress={() => setProject("")} />
        </View>
      ) : null}
      <Field
        label="Search"
        placeholder="e.g. wedding Pokhara"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        onSubmitEditing={() => setSubmitted(query.trim())}
      />
      <Field
        label="Free on"
        placeholder="YYYY-MM-DD"
        hint={freeOn ? `${formatBS(freeOn)}. Only creators free that day.` : "Your shoot date, to see who is free."}
        value={freeOnText}
        onChangeText={setFreeOnText}
        keyboardType="numbers-and-punctuation"
      />
      {/* D-068: pick several days on a calendar instead of typing one. */}
      <Button title="Who's free? Pick days on a calendar" variant="secondary" icon="calendar" onPress={() => router.push("/available")} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Chips
          options={[{ value: "", label: "All shoot types" }, ...categories.map((x) => ({ value: x.slug, label: x.name }))]}
          value={category}
          onChange={setCategory}
        />
      </ScrollView>
      <Chips options={KINDS} value={kind} onChange={setKind} />
      <Chips options={SERVICES} value={service} onChange={setService} />
      {(service === "content" || kind === "influencer") && niches.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Chips options={[{ value: "", label: "Any niche" }, ...niches]} value={niche} onChange={setNiche} />
        </ScrollView>
      )}
      <Chips options={SORTS} value={ordering} onChange={setOrdering} />
      {Boolean(district || maxPrice) && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
          <T variant="small" tone="muted">
            {[district && `In ${district}`, maxPrice && `from ${formatNPR(Number(maxPrice))} or less`]
              .filter(Boolean)
              .join(" · ")}
          </T>
          <Button
            title="Clear"
            variant="ghost"
            onPress={() => {
              setDistrict("");
              setMaxPrice("");
            }}
          />
        </View>
      )}
      <T bold>{loading ? "Searching…" : `${first.data?.count ?? 0} found`}</T>
      <ErrorText message={error} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
    <FlatList
      style={{ backgroundColor: c.page }}
      contentContainerStyle={{ padding: space.lg, gap: space.lg }}
      data={results}
      keyExtractor={(item) => String(item.id)}
      renderItem={({ item }) => <CreatorCard creator={item} projectId={project || undefined} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        loading ? (
          <CreatorCardSkeletons />
        ) : (
          <Empty icon="search" title="No creators match" text="Try another shoot type or fewer filters." />
        )
      }
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      refreshControl={<RefreshControl refreshing={false} onRefresh={first.reload} />}
    />
    <CompareBar />
    </View>
  );
}
