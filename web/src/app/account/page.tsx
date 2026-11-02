"use client";
/**
 * /account: account settings (picture, name, business, password).
 *
 * D-071: creators and studios keep everything about their account and
 * profile on one page, My studio, so they are sent to its Account tab.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { AccountSettings } from "@/components/AccountSettings";
import { RequireUser } from "@/components/RequireUser";
import { Container, Loading, PageHeader } from "@/components/ui";
import type { User } from "@/lib/types";

function Account({ user }: { user: User }) {
  const router = useRouter();
  const isCreator = user.role === "creator";
  useEffect(() => {
    if (isCreator) router.replace("/dashboard?tab=Account");
  }, [isCreator, router]);
  if (isCreator) return <Loading />;
  return (
    <Container className="py-10">
      <PageHeader title="Account" description={user.email} />
      <AccountSettings user={user} />
    </Container>
  );
}

export default function AccountPage() {
  return <RequireUser>{(user) => <Account user={user} />}</RequireUser>;
}
