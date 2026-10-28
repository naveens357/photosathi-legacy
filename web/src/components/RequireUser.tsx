"use client";
/**
 * Guard for signed-in pages: sends visitors to the login page and returns
 * them afterwards. The API enforces the real permissions; this only avoids
 * showing an empty page.
 */
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/lib/auth";
import type { Role, User } from "@/lib/types";

import { Container } from "./ui";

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

  if (loading || !user) {
    return <Container className="py-16 text-center text-muted">Loading…</Container>;
  }
  if (role && user.role !== role) {
    return (
      <Container className="py-16 text-center text-muted">
        This page is for {role} accounts.
      </Container>
    );
  }
  return <>{children(user)}</>;
}
