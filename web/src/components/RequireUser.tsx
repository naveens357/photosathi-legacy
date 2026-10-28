"use client";
/**
 * Guard for signed-in pages: sends visitors to the login page and returns
 * them afterwards. The API enforces the real permissions; this only avoids
 * showing an empty page.
 */
import { Lock } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/lib/auth";
import type { Role, User } from "@/lib/types";

import { ButtonLink, Container, EmptyState, Loading } from "./ui";

export function RequireUser({
  role,
  children,
}: {
  role?: Role;
  children: (user: User) => React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, router, pathname]);

  if (loading || !user) return <Loading />;
  if (role && user.role !== role) {
    return (
      <Container className="py-16">
        <EmptyState
          icon={Lock}
          title={`This page is for ${role} accounts`}
          text="You're signed in with a different account type."
          action={<ButtonLink href="/creators">Find creators</ButtonLink>}
        />
      </Container>
    );
  }
  return <>{children(user)}</>;
}
