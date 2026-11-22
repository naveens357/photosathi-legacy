/**
 * Calls for the assistant features (D-077), shared with the website's
 * lib/assistant.ts: smart search, recommendations and team suggestions.
 * The API does the thinking; the app only shows its answers.
 */
import { api } from "./api";
import type { CreatorProfile, ProjectRole } from "./types";

/** A creator card with the reasons it was suggested ("Shoots Wedding"). */
export type SuggestedCreator = CreatorProfile & { reasons: string[] };

export interface SmartSearchResult {
  filters: Record<string, string>;
  engine: "rules" | "ai";
  understood: boolean;
}

export interface TeamPlan {
  understood: Record<string, string>;
  engine: "rules" | "ai";
  roles: {
    role: string;
    label: string;
    project_role: ProjectRole;
    service: string;
    why: string;
    creators: SuggestedCreator[];
  }[];
}

/** Read a plain-language search into Discover's filters. */
export function smartSearch(text: string): Promise<SmartSearchResult> {
  return api<SmartSearchResult>(`/api/v1/ai/search/?q=${encodeURIComponent(text)}`);
}
