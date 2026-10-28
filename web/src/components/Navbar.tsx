"use client";
/**
 * Top navigation bar. Its links change with the signed-in user's role.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";

import { Container } from "./ui";

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const active = usePathname().startsWith(href);
  return (
    <Link
      href={href}
      className={`rounded-lg px-3 py-2 text-sm font-medium ${
        active ? "bg-brand-50 text-brand-700" : "text-ink hover:bg-stone-100"
      }`}
    >
      {children}
    </Link>
  );
}

export function Navbar() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
      <Container className="flex h-16 items-center gap-2">
        <Link href="/" className="mr-4 flex items-center gap-2 text-lg font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 text-white">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden
            >
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </span>
          PhotoSathi
        </Link>
        <nav className="flex flex-1 flex-wrap items-center gap-1">
          <NavLink href="/creators">Find creators</NavLink>
          {user && <NavLink href="/bookings">Bookings</NavLink>}
          {user && <NavLink href="/messages">Messages</NavLink>}
          {user?.role === "creator" && <NavLink href="/dashboard">My studio</NavLink>}
          {user?.role === "admin" && (
            <a
              href={`${API_URL}/admin/`}
              className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-stone-100"
            >
              Admin
            </a>
          )}
        </nav>
        {!loading && !user && (
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-stone-100"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-600"
            >
              Sign up
            </Link>
          </div>
        )}
        {user && (
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted sm:inline">
              {user.first_name || user.email}
              <span className="ml-1 rounded bg-stone-100 px-1.5 py-0.5 text-xs capitalize">
                {user.role}
              </span>
            </span>
            <button
              onClick={() => {
                logout();
                router.push("/");
              }}
              className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-stone-100"
            >
              Log out
            </button>
          </div>
        )}
      </Container>
    </header>
  );
}
