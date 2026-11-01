/**
 * /sitemap.xml for search engines (D-066): the home page, search, each
 * shoot type's search and every listed creator's profile, with the date
 * each profile last changed. Private pages (bookings, messages...) are
 * left out and blocked in robots.ts.
 */
import type { MetadataRoute } from "next";

import { serverGet } from "@/lib/server-api";
import type { Category, CreatorProfile, Paginated } from "@/lib/types";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
// Enough pages for thousands of creators; stops a broken API looping.
const MAX_PAGES = 50;

// Rebuilt at most once an hour rather than on every crawler visit.
export const revalidate = 3600;

/** Every listed creator, following the API's pages. */
async function allCreators(): Promise<CreatorProfile[]> {
  const creators: CreatorProfile[] = [];
  let path: string | null = "/api/v1/creators/";
  for (let page = 0; path && page < MAX_PAGES; page++) {
    const data: Paginated<CreatorProfile> | null = await serverGet<Paginated<CreatorProfile>>(path);
    if (!data) break;
    creators.push(...data.results);
    path = data.next ? new URL(data.next).pathname + new URL(data.next).search : null;
  }
  return creators;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [creators, categories] = await Promise.all([
    allCreators(),
    serverGet<Category[]>("/api/v1/categories/"),
  ]);
  return [
    { url: `${SITE}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE}/creators`, changeFrequency: "daily", priority: 0.9 },
    ...(categories ?? []).map((category) => ({
      url: `${SITE}/creators?category=${category.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...creators.map((creator) => ({
      url: `${SITE}/creators/${creator.id}`,
      lastModified: creator.updated_at,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
