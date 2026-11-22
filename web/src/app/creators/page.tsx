"use client";
/**
 * Creator search page (README §3, MVP item 5).
 *
 * Filters live in the URL (`/creators?category=wedding&district=Kaski`), so
 * a search can be bookmarked or shared, and Back returns to the same
 * results. All filtering is done by the API. On phones the filters open
 * in a side sheet; on desktop they stay in a sidebar (playbook §5).
 *
 * `?project=<id>` means the person came from "Hire for this project"
 * (D-044). It isn't a filter, so it is kept out of the API query and the
 * filter count, survives "Clear all filters", and is passed on to each
 * profile link so the booking form can pick that project.
 */
import { RotateCcw, SearchX, SlidersHorizontal, WifiOff } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

import { CreatorCard, CreatorCardSkeletons } from "@/components/CreatorCard";
import { Dialog } from "@/components/Dialog";
import { SmartSearch } from "@/components/SmartSearch";
import {
  Alert,
  Button,
  Checkbox,
  Container,
  EmptyState,
  Field,
  Input,
  Loading,
  Select,
} from "@/components/ui";
import { api } from "@/lib/api";
import { describeFilters } from "@/lib/assistant";
import { todayISO } from "@/lib/format";
import { formatBS } from "@/lib/nepaliDate";
import type { Category, Choices, CreatorProfile, Paginated } from "@/lib/types";

/** Query parameters the search API understands. */
type FilterKey =
  | "q"
  | "category"
  | "district"
  | "service"
  | "max_price"
  | "min_rating"
  | "verified"
  | "kind"
  | "available_on"
  | "niche"
  | "ordering";

const BUDGETS = [10000, 25000, 50000, 100000, 200000];

/** The filter controls, shown in the sidebar or the mobile sheet. */
function Filters({
  params,
  setFilter,
  categories,
  choices,
}: {
  params: URLSearchParams;
  setFilter: (key: FilterKey, value: string) => void;
  categories: Category[];
  choices: Choices | null;
}) {
  const [query, setQuery] = useState(params.get("q") ?? "");
  useEffect(() => setQuery(params.get("q") ?? ""), [params]);

  return (
    <div className="space-y-5">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setFilter("q", query.trim());
        }}
      >
        <Field label="Search" hint="Name, style, gear or place. Press Enter to search.">
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </Field>
      </form>
      <Field
        label="Free on"
        hint={
          params.get("available_on")
            ? `${formatBS(params.get("available_on"))}. Only creators free that day.`
            : "Pick your shoot date to see who is free."
        }
      >
        <Input
          type="date"
          min={todayISO()}
          value={params.get("available_on") ?? ""}
          onChange={(e) => setFilter("available_on", e.target.value)}
        />
      </Field>
      <Field label="Shoot type">
        <Select
          value={params.get("category") ?? ""}
          onChange={(e) => setFilter("category", e.target.value)}
        >
          <option value="">All shoot types</option>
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
              <optgroup key={province} label={`${province} Province`}>
                {districts.map((district) => (
                  <option key={district}>{district}</option>
                ))}
              </optgroup>
            ))}
        </Select>
      </Field>
      <Field label="Who">
        <Select
          value={params.get("kind") ?? ""}
          onChange={(e) => setFilter("kind", e.target.value)}
        >
          <option value="">Individuals and studios</option>
          <option value="individual">Individual creators</option>
          <option value="studio">Photo studios</option>
          <option value="influencer">Influencers and content creators</option>
        </Select>
      </Field>
      <Field label="Service">
        <Select
          value={params.get("service") ?? ""}
          onChange={(e) => setFilter("service", e.target.value)}
        >
          <option value="">Any service</option>
          <option value="photo">Photography</option>
          <option value="video">Videography</option>
          <option value="content">Content creators &amp; influencers</option>
          <option value="editing">Editors</option>
          <option value="drone">Drone pilots</option>
        </Select>
      </Field>
      {(params.get("service") === "content" || params.get("kind") === "influencer") && choices && (
        <Field label="Niche" hint="What the influencer makes content about.">
          <Select
            value={params.get("niche") ?? ""}
            onChange={(e) => setFilter("niche", e.target.value)}
          >
            <option value="">Any niche</option>
            {choices.niches.map((niche) => (
              <option key={niche.value} value={niche.value}>
                {niche.label}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Budget" hint="Compared with each creator's cheapest package.">
        <Select
          value={params.get("max_price") ?? ""}
          onChange={(e) => setFilter("max_price", e.target.value)}
        >
          <option value="">Any budget</option>
          {BUDGETS.map((amount) => (
            <option key={amount} value={amount}>
              Up to NPR {amount.toLocaleString("en-IN")}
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
          <option value="4">4 stars and up</option>
          <option value="3">3 stars and up</option>
        </Select>
      </Field>
      <Checkbox
        label="Verified creators only"
        checked={params.get("verified") === "true"}
        onChange={(e) => setFilter("verified", e.target.checked ? "true" : "")}
      />
    </div>
  );
}

function SearchPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [results, setResults] = useState<Paginated<CreatorProfile> | null>(null);
  const [extra, setExtra] = useState<CreatorProfile[]>([]);
  const [nextUrl, setNextUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    api<Category[]>("/api/v1/categories/")
      .then(setCategories)
      .catch(() => {});
    api<Choices>("/api/v1/choices/")
      .then(setChoices)
      .catch(() => {});
  }, []);

  // The project being hired for travels with the search but isn't sent
  // to the creator API (see the file comment).
  const projectId = params.get("project");
  const linkSuffix = projectId ? `?project=${encodeURIComponent(projectId)}` : "";
  const clearHref = `/creators${linkSuffix}`;
  const apiParams = new URLSearchParams(params.toString());
  apiParams.delete("project");
  // D-077: the sentence typed into the smart search, shown again in the
  // box; the filters it was read as are the other parameters.
  const ask = params.get("ask");
  apiParams.delete("ask");
  const queryString = apiParams.toString();
  const search = useCallback(() => {
    setLoading(true);
    setFailed(false);
    setExtra([]);
    api<Paginated<CreatorProfile>>(`/api/v1/creators/?${queryString}`)
      .then((page) => {
        setResults(page);
        setNextUrl(page.next);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [queryString]);
  useEffect(search, [search]);

  /** Change one filter and update the URL (which triggers a new search). */
  function setFilter(key: FilterKey, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    // Changed by hand: the filters no longer match the typed sentence.
    next.delete("ask");
    router.replace(`/creators?${next.toString()}`, { scroll: false });
  }

  /** Fetch the next page of results and add it below the current ones. */
  async function loadMore() {
    if (!nextUrl) return;
    setLoadingMore(true);
    try {
      const url = new URL(nextUrl);
      const page = await api<Paginated<CreatorProfile>>(url.pathname + url.search);
      setExtra((previous) => [...previous, ...page.results]);
      setNextUrl(page.next);
    } finally {
      setLoadingMore(false);
    }
  }

  const shown = [...(results?.results ?? []), ...extra];
  const activeFilters = [...params.keys()].filter(
    (key) => key !== "ordering" && key !== "project" && key !== "ask",
  ).length;
  const readAs = ask
    ? describeFilters(
        Object.fromEntries(apiParams.entries()),
        (slug) => categories.find((category) => category.slug === slug)?.name,
      )
    : [];
  const filterProps = { params, setFilter, categories, choices };

  return (
    <Container className="py-8">
      <h1 className="type-h1">Find creators</h1>
      <div className="mt-5 max-w-3xl">
        {/* key: a new search from the home page refills the box. */}
        <SmartSearch key={ask ?? ""} initial={ask ?? ""} projectId={projectId} />
        {ask && (
          <p className="type-body-sm mt-2 text-muted">
            {readAs.length > 0 ? (
              <>
                Read as: <span className="font-semibold text-ink">{readAs.join(" · ")}</span>.
                Change any filter below.
              </>
            ) : (
              "Searching profiles for those words. Try naming a shoot type, place, budget or date."
            )}
          </p>
        )}
      </div>
      {projectId && (
        <div className="mt-4">
          <Alert tone="info" title="Hiring for your project">
            Open a creator and send a booking request. Your project is already picked in the form.
          </Alert>
        </div>
      )}
      <div className="mt-6 grid gap-8 lg:grid-cols-[264px_1fr]">
        <aside
          aria-label="Filters"
          className="hidden lg:block lg:sticky lg:top-[calc(var(--header-h,72px)+1rem)] lg:self-start"
        >
          <Filters {...filterProps} />
          {activeFilters > 0 && (
            <Button
              variant="ghost"
              icon={RotateCcw}
              className="mt-4 w-full"
              onClick={() => router.replace(clearHref)}
            >
              Clear all filters
            </Button>
          )}
        </aside>

        <section aria-live="polite" aria-busy={loading}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="type-body font-semibold">
              {loading
                ? "Searching…"
                : failed
                  ? "Search unavailable"
                  : `${results?.count ?? 0} creator${results?.count === 1 ? "" : "s"} found`}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                icon={SlidersHorizontal}
                className="lg:hidden"
                onClick={() => setSheetOpen(true)}
              >
                Filters{activeFilters > 0 && ` (${activeFilters})`}
              </Button>
              <label className="sr-only" htmlFor="sort">
                Sort by
              </label>
              <Select
                id="sort"
                className="w-auto"
                value={params.get("ordering") ?? "newest"}
                onChange={(e) =>
                  setFilter("ordering", e.target.value === "newest" ? "" : e.target.value)
                }
              >
                <option value="newest">Newest</option>
                <option value="rating">Highest rated</option>
                <option value="price_low">Price: low to high</option>
                <option value="price_high">Price: high to low</option>
                <option value="followers">Most followers (influencers)</option>
              </Select>
            </div>
          </div>

          {loading && <CreatorCardSkeletons label="Finding creators…" />}
          {!loading && failed && (
            <EmptyState
              icon={WifiOff}
              title="We couldn't load creators"
              text="Check your connection and try again. Your filters are kept."
              action={<Button onClick={search}>Try again</Button>}
            />
          )}
          {!loading && !failed && shown.length === 0 && (
            <EmptyState
              icon={SearchX}
              title="No creators match these filters"
              text="Try a wider budget, another district, or fewer filters."
              action={
                <Button
                  variant="secondary"
                  icon={RotateCcw}
                  onClick={() => router.replace(clearHref)}
                >
                  Clear all filters
                </Button>
              }
            />
          )}
          {!loading && !failed && (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((creator) => (
                <CreatorCard key={creator.id} creator={creator} linkSuffix={linkSuffix} />
              ))}
            </div>
          )}
          {!loading && nextUrl && (
            <div className="mt-8 text-center">
              <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
                Show more creators
              </Button>
            </div>
          )}
          {!loading && results && results.count > 0 && (
            <div className="mt-8">
              <Alert tone="info">
                Ratings come only from clients who completed a booking. Prices show each
                creator&apos;s cheapest package.
              </Alert>
            </div>
          )}
        </section>
      </div>

      <Dialog open={sheetOpen} onClose={() => setSheetOpen(false)} title="Filters" variant="sheet">
        <Filters {...filterProps} />
        <div className="mt-6 flex gap-2">
          <Button className="flex-1" onClick={() => setSheetOpen(false)}>
            Show {results?.count ?? 0} result{results?.count === 1 ? "" : "s"}
          </Button>
          {activeFilters > 0 && (
            <Button variant="ghost" onClick={() => router.replace(clearHref)}>
              Clear
            </Button>
          )}
        </div>
      </Dialog>
    </Container>
  );
}

export default function CreatorsPage() {
  // useSearchParams needs a Suspense boundary for Next.js to pre-render.
  return (
    <Suspense fallback={<Loading />}>
      <SearchPage />
    </Suspense>
  );
}
