/**
 * Calls and labels for the assistant features (D-077): smart search,
 * recommendations and team suggestions. The API does the thinking; these
 * helpers only fetch and describe its answers.
 */
import { api } from "./api";
import { formatNPR } from "./format";
import { formatBS } from "./nepaliDate";
import type { CreatorProfile, ProjectRole } from "./types";

/** A creator card with the reasons it was suggested ("Shoots Wedding"). */
export type SuggestedCreator = CreatorProfile & { reasons: string[] };

export interface SmartSearchResult {
  /** Query parameters for /creators, e.g. {district: "Kaski"}. */
  filters: Record<string, string>;
  /** "ai" when the optional language model helped, else "rules". */
  engine: "rules" | "ai";
  understood: boolean;
}

export interface TeamRole {
  role: string;
  label: string;
  project_role: ProjectRole;
  service: string;
  why: string;
  creators: SuggestedCreator[];
}

export interface TeamPlan {
  understood: Record<string, string>;
  engine: "rules" | "ai";
  roles: TeamRole[];
}

/** Read a plain-language search into filters. */
export function smartSearch(text: string): Promise<SmartSearchResult> {
  return api<SmartSearchResult>(`/api/v1/ai/search/?q=${encodeURIComponent(text)}`);
}

/**
 * The /creators address for a typed search: the filters it was read as,
 * or a plain word search when nothing could be read. `ask` keeps the
 * sentence so the search box can show it again.
 */
export async function smartSearchHref(text: string, projectId?: string | null): Promise<string> {
  const params = new URLSearchParams();
  try {
    const result = await smartSearch(text);
    if (result.understood) {
      Object.entries(result.filters).forEach(([key, value]) => params.set(key, value));
    } else {
      params.set("q", text);
    }
  } catch {
    params.set("q", text);
  }
  params.set("ask", text);
  if (projectId) params.set("project", projectId);
  return `/creators?${params.toString()}`;
}

const SERVICE_LABEL: Record<string, string> = {
  photo: "Photographers",
  video: "Videographers",
  content: "Content creators",
  editing: "Editors",
  drone: "Drone pilots",
};
const ORDERING_LABEL: Record<string, string> = {
  rating: "Top rated first",
  price_low: "Cheapest first",
  followers: "Most followers first",
};

/**
 * Short labels for the filters a search was read as, e.g. "Kaski",
 * "Up to NPR 1,00,000", "Free on 12 Mangsir 2083".
 *
 * @param categoryName - turns a shoot-type slug into its name.
 */
export function describeFilters(
  filters: Record<string, string>,
  categoryName: (slug: string) => string | undefined,
): string[] {
  const labels: string[] = [];
  if (filters.category) labels.push(categoryName(filters.category) ?? filters.category);
  if (filters.service) labels.push(SERVICE_LABEL[filters.service] ?? filters.service);
  if (filters.kind === "studio") labels.push("Studios");
  if (filters.niche) labels.push(`Niche: ${filters.niche.replace("_", " ")}`);
  if (filters.district) labels.push(filters.district);
  const min = Number(filters.min_price);
  const max = Number(filters.max_price);
  if (filters.min_price && filters.max_price) {
    labels.push(`${formatNPR(min)} to ${formatNPR(max)}`);
  } else if (filters.max_price) {
    labels.push(`Up to ${formatNPR(max)}`);
  } else if (filters.min_price) {
    labels.push(`From ${formatNPR(min)}`);
  }
  if (filters.available_on) {
    const days = filters.available_on.split(",");
    labels.push(days.length === 1 ? `Free on ${formatBS(days[0])}` : `Free on ${days.length} days`);
  }
  if (filters.ordering && ORDERING_LABEL[filters.ordering]) {
    labels.push(ORDERING_LABEL[filters.ordering]);
  }
  if (filters.verified === "true") labels.push("Verified only");
  return labels;
}
