/**
 * Site-wide notice that the prototype runs on demo data (D-022, D-023).
 *
 * The playbook (§6, §13) asks for demo content to be labelled clearly so
 * no made-up creator, review or booking is mistaken for a real one.
 * Shown while NEXT_PUBLIC_DEMO_MODE is "true" (the default in Docker).
 */
import { Info } from "lucide-react";

export function DemoNotice() {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== "true") return null;
  return (
    <div className="border-b border-info-border bg-info-bg text-info-text">
      <p className="type-body-sm mx-auto flex max-w-[1200px] items-center gap-2 px-4 py-2 sm:px-6 lg:px-8">
        <Info className="h-4 w-4 shrink-0" aria-hidden />
        <span>
          <strong className="font-semibold">Prototype.</strong> Creators, photos, reviews and
          bookings shown here are demo data made for testing.
        </span>
      </p>
    </div>
  );
}
