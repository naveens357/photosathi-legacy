/**
 * Discover: search and filter creators and studios (README §3, MVP item 5).
 * All filtering is done by the API, exactly as on the website.
 */
import { useEffect, useState } from "react";
import { FlatList, RefreshControl, ScrollView, View } from "react-native";

import { CreatorCard } from "@/components/CreatorCard";
import { Chips, Empty, ErrorText, Field, Loading, T } from "@/components/ui";
import { api } from "@/lib/api";
import { space, usePalette } from "@/lib/theme";
import type { Category, CreatorProfile, Paginated } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const KINDS = [
  { value: "", label: "All" },
  { value: "individual", label: "Creators" },
  { value: "studio", label: "Studios" },
];
const SERVICES = [
  { value: "", label: "Photo or video" },
  { value: "photo", label: "Photo" },
  { value: "video", label: "Video" },
];
const SORTS = [
  { value: "", label: "Newest" },
  { value: "rating", label: "Top rated" },
  { value: "price_low", label: "Lowest price" },
];

export default function Discover() {
  const c = usePalette();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [category, setCategory] = useState("");
  const [kind, setKind] = useState("");
  const [service, setService] = useState("");
  const [ordering, setOrdering] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const params = new URLSearchParams(
    Object.entries({ q: submitted, category, kind, service, ordering }).filter(([, v]) => v),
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
  }, []);

  async function loadMore() {
    if (!next) return;
    const url = new URL(next);
    const page = await api<Paginated<CreatorProfile>>(url.pathname + url.search);
    setMore({ key: params, items: [...(extra?.items ?? []), ...page.results], next: page.next });
  }

  const header = (
    <View style={{ gap: space.md, paddingBottom: space.md }}>
      <Field
        label="Search"
        placeholder="e.g. wedding Pokhara"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        onSubmitEditing={() => setSubmitted(query.trim())}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Chips
          options={[{ value: "", label: "All shoot types" }, ...categories.map((x) => ({ value: x.slug, label: x.name }))]}
          value={category}
          onChange={setCategory}
        />
      </ScrollView>
      <Chips options={KINDS} value={kind} onChange={setKind} />
      <Chips options={SERVICES} value={service} onChange={setService} />
      <Chips options={SORTS} value={ordering} onChange={setOrdering} />
      <T bold>{loading ? "Searching…" : `${first.data?.count ?? 0} found`}</T>
      <ErrorText message={error} />
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: c.page }}
      contentContainerStyle={{ padding: space.lg, gap: space.lg }}
      data={results}
      keyExtractor={(item) => String(item.id)}
      renderItem={({ item }) => <CreatorCard creator={item} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        loading ? (
          <Loading label="Finding creators…" />
        ) : (
          <Empty icon="search" title="No creators match" text="Try another shoot type or fewer filters." />
        )
      }
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      refreshControl={<RefreshControl refreshing={false} onRefresh={first.reload} />}
    />
  );
}
