"use client";
/**
 * Keeps unfinished professionals on their setup (D-045).
 *
 * A photographer, studio, content creator or editor who signs up (by
 * email or Google) must finish their profile before using the rest of the
 * site; until then they are hidden from clients anyway. On any other
 * page this sends them to My studio, where the checklist is. Their
 * account page stays open so they can add a name or picture.
 */
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/lib/auth";
import { useSetup } from "@/lib/setup";

// Pages an unfinished professional may still open, including the emailed
// links (D-053), which must run before any redirect.
const ALLOWED = [
  "/dashboard",
  "/account",
  "/login",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
];

export function SetupGate() {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isCreator = user?.role === "creator";
  const { setup } = useSetup(isCreator, pathname);

  useEffect(() => {
    if (!setup || setup.listed) return;
    if (ALLOWED.some((path) => pathname.startsWith(path))) return;
    router.replace("/dashboard?setup=1");
  }, [setup, pathname, router]);

  return null;
}
