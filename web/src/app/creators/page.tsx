"use client";
/**
 * Creator search page (README §3, MVP item 5).
 *
 * Filters live in the URL (`/creators?category=wedding&district=Kaski`), so
 * a search can be bookmarked or shared. All filtering is done by the API.
 */
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { CreatorCard } from "@/components/CreatorCard";
import { Button, Container, Field, Input, Select } from "@/components/ui";
import { api } from "@/lib/api";
import type { Category, Choices, CreatorProfile, Paginated } from "@/lib/types";

/** Query parameters the search API understands. */
type FilterKey =
  "q" | "category" | "district" | "service" | "max_price" | "min_rating" | "verified" | "ordering";

function SearchPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [results, setResults] = useState<Paginated<CreatorProfile> | null>(null);
  const [extra, setExtra] = useState<CreatorProfile[]>([]);
  const [nextUrl, setNextUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(params.get("q") ?? "");

  useEffect(() => {
    api<Category[]>("/api/v1/categories/")
      .then(setCategories)
      .catch(() => {});
    api<Choices>("/api/v1/choices/")
      .then(setChoices)
      .catch(() => {});
  }, []);

  const queryString = params.toString();
  useEffect(() => {
    setLoading(true);
    setExtra([]);
    api<Paginated<CreatorProfile>>(`/api/v1/creators/?${queryString}`)
      .then((page) => {
        setResults(page);
        setNextUrl(page.next);
      })
      .catch(() => setResults({ count: 0, next: null, previous: null, results: [] }))
      .finally(() => setLoading(false));
  }, [queryString]);

  /** Change one filter and update the URL (which triggers a new search). */
  function setFilter(key: FilterKey, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/creators?${next.toString()}`, { scroll: false });
  }

  /** Fetch the next page of results and add it below the current ones. */
  async function loadMore() {
    if (!nextUrl) return;
    const url = new URL(nextUrl);
    const page = await api<Paginated<CreatorProfile>>(url.pathname + url.search);
    setExtra((previous) => [...previous, ...page.results]);
    setNextUrl(page.next);
  }

  const shown = [...(results?.results ?? []), ...extra];

  return (
    <Container className="grid gap-8 py-8 lg:grid-cols-[260px_1fr]">
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setFilter("q", query.trim());
          }}
        >
          <Field label="Search">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, style, gear, city…"
            />
          </Field>
        </form>
        <Field label="Shoot type">
          <Select
            value={params.get("category") ?? ""}
            onChange={(e) => setFilter("category", e.target.value)}
          >
            <option value="">All types</option>
            {categories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="District">
          <Select
            value={params.get("district") ?? ""}
            onChange={(e) => setFilter("district", e.target.value)}
          >
            <option value="">Anywhere in Nepal</option>
            {choices &&
              Object.entries(choices.districts).map(([province, districts]) => (
                <optgroup key={province} label={province}>
                  {districts.map((district) => (
                    <option key={district}>{district}</option>
                  ))}
                </optgroup>
              ))}
          </Select>
        </Field>
        <Field label="Service">
          <Select
            value={params.get("service") ?? ""}
            onChange={(e) => setFilter("service", e.target.value)}
          >
            <option value="">Photo or video</option>
            <option value="photo">Photography</option>
            <option value="video">Videography</option>
          </Select>
        </Field>
        <Field label="Budget (starting price up to)">
          <Select
            value={params.get("max_price") ?? ""}
            onChange={(e) => setFilter("max_price", e.target.value)}
          >
            <option value="">Any budget</option>
            {[10000, 25000, 50000, 100000, 200000].map((amount) => (
              <option key={amount} value={amount}>
                NPR {amount.toLocaleString("en-IN")}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Rating">
          <Select
            value={params.get("min_rating") ?? ""}
            onChange={(e) => setFilter("min_rating", e.target.value)}
          >
            <option value="">Any rating</option>
            <option value="4">4★ and up</option>
            <option value="3">3★ and up</option>
          </Select>
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={params.get("verified") === "true"}
            onChange={(e) => setFilter("verified", e.target.checked ? "true" : "")}
            className="h-4 w-4 accent-brand-500"
          />
          Verified creators only
        </label>
        {queryString && (
          <Button variant="ghost" className="w-full" onClick={() => router.replace("/creators")}>
            Clear filters
          </Button>
        )}
      </aside>

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">
            {loading
              ? "Searching…"
              : `${results?.count ?? 0} creator${results?.count === 1 ? "" : "s"}`}
          </h1>
          <Select
            className="w-auto"
            value={params.get("ordering") ?? "newest"}
            onChange={(e) =>
              setFilter("ordering", e.target.value === "newest" ? "" : e.target.value)
            }
            aria-label="Sort by"
          >
            <option value="newest">Newest</option>
            <option value="rating">Highest rated</option>
            <option value="price_low">Price: low to high</option>
            <option value="price_high">Price: high to low</option>
          </Select>
        </div>
        {!loading && shown.length === 0 && (
          <p className="rounded-xl border border-dashed border-line p-10 text-center text-muted">
            No creators match these filters. Try a wider budget or another district.
          </p>
        )}
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((creator) => (
            <CreatorCard key={creator.id} creator={creator} />
          ))}
        </div>
        {nextUrl && (
          <div className="mt-6 text-center">
            <Button variant="secondary" onClick={loadMore}>
              Show more
            </Button>
          </div>
        )}
      </section>
    </Container>
  );
}

export default function CreatorsPage() {
  // useSearchParams needs a Suspense boundary for Next.js to pre-render.
  return (
    <Suspense>
      <SearchPage />
    </Suspense>
  );
}
