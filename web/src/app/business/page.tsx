"use client";
/**
 * Business manager (D-078): the tool creators and studios run their
 * business with, including work they get outside PhotoSathi.
 *
 * Tabs: Overview, Jobs, Clients and Quotes and invoices (the CRM,
 * D-079), Tasks, Team and pay (studios only), Money, Stock. `?tab=`
 * opens one directly. Clients book once and leave; creators and studios
 * stay for years, so this is built for them.
 */
import { useEffect, useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import { Container, PageHeader } from "@/components/ui";
import type { StaffReport } from "@/lib/business";
import type { User } from "@/lib/types";
import { useApiData } from "@/lib/useApiData";

import { Clients } from "./Clients";
import { Documents } from "./Documents";
import { Jobs } from "./Jobs";
import { Money } from "./Money";
import { Overview } from "./Overview";
import { Stock } from "./Stock";
import { Tasks } from "./Tasks";
import { Team } from "./Team";

const ALL_TABS = [
  "Overview",
  "Jobs",
  "Clients",
  "Quotes and invoices",
  "Tasks",
  "Team and pay",
  "Money",
  "Stock",
] as const;
type Tab = (typeof ALL_TABS)[number];

function Manager({ user }: { user: User }) {
  const studio = user.creator_kind === "studio";
  const tabs = ALL_TABS.filter((name) => studio || name !== "Team and pay");
  const [tab, setTab] = useState<Tab>("Overview");
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab");
    if (
      wanted &&
      (ALL_TABS as readonly string[]).includes(wanted) &&
      (studio || wanted !== "Team and pay")
    ) {
      setTab(wanted as Tab);
    }
  }, [studio]);
  // Team members, for "assign to" and "paid to" lists.
  const team = useApiData<StaffReport>(studio ? "/api/v1/business/team/" : null);
  const members = (team.data?.members ?? []).map(({ member_id, name }) => ({ member_id, name }));

  return (
    <Container className="py-8">
      <PageHeader
        title="Business manager"
        description="Every job, including ones from outside PhotoSathi, with your tasks, money, team pay and stock."
      />
      <div
        className="mb-8 flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--line)]"
        role="tablist"
      >
        {tabs.map((name) => (
          <button
            key={name}
            role="tab"
            aria-selected={tab === name}
            onClick={() => setTab(name)}
            className={`type-body h-11 shrink-0 border-b-2 px-4 font-semibold ${
              tab === name
                ? "border-brand text-brand-text"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "Overview" && <Overview studio={studio} />}
        {tab === "Jobs" && <Jobs />}
        {tab === "Clients" && <Clients />}
        {tab === "Quotes and invoices" && <Documents />}
        {tab === "Tasks" && <Tasks team={members} />}
        {tab === "Team and pay" && studio && <Team />}
        {tab === "Money" && <Money team={members} />}
        {tab === "Stock" && <Stock />}
      </div>
    </Container>
  );
}

export default function BusinessPage() {
  return <RequireUser role="creator">{(user) => <Manager user={user} />}</RequireUser>;
}
