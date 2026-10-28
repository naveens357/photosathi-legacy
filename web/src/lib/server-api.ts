/**
 * Server-side API reads for pages rendered by Next.js (public pages only).
 *
 * Inside Docker the API is reached by its service name (`API_INTERNAL_URL`),
 * not `localhost`. Rendering public profiles on the server lets search
 * engines index them (D-004). Only import this from server components.
 */

const INTERNAL_URL =
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/**
 * GET a public API path.
 *
 * @returns the parsed JSON, or null if the API answered 404 or is down.
 */
export async function serverGet<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${INTERNAL_URL}${path}`, { cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
