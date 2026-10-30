/**
 * Shown while the next page is being prepared (D-054). Next.js swaps it in
 * automatically during navigation, so a slow page never looks frozen.
 */
import { Loading } from "@/components/ui";

export default function PageLoading() {
  return <Loading label="Developing your page…" />;
}
