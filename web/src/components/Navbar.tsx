"use client";
/**
 * Top navigation. Task-based labels, role-aware links (the server still
 * checks every permission), and a labelled menu on phones (playbook §7).
 */
import {
  Calendar,
  ChartColumn,
  Camera,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Shield,
  SquareUserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";

import { ThemeToggle } from "./ThemeToggle";
import { ButtonLink, Container } from "./ui";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Search;
  external?: boolean;
}

function NavLink({ item, onClick }: { item: NavItem; onClick?: () => void }) {
  const pathname = usePathname();
  const active = !item.external && pathname.startsWith(item.href);
  const Icon = item.icon;
  const className = `type-body-sm flex h-10 items-center gap-2 rounded-sm px-3 font-medium ${
    active ? "bg-brand-soft text-brand-text" : "text-ink hover:bg-sunken"
  }`;
  const content = (
    <>
      <Icon className="h-4 w-4" aria-hidden />
      {item.label}
    </>
  );
  return item.external ? (
    <a href={item.href} className={className} onClick={onClick}>
      {content}
    </a>
  ) : (
    <Link
      href={item.href}
      className={className}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      {content}
    </Link>
  );
}

export function Navbar() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the phone menu whenever the page changes.
  useEffect(() => setMenuOpen(false), [pathname]);

  const items: NavItem[] = [{ href: "/creators", label: "Find creators", icon: Search }];
  if (user) {
    items.push({ href: "/bookings", label: "Bookings", icon: Calendar });
    items.push({ href: "/messages", label: "Messages", icon: MessageSquare });
    items.push({ href: "/insights", label: "Insights", icon: ChartColumn });
  }
  if (user?.role === "creator")
    items.push({ href: "/dashboard", label: "My studio", icon: Camera });
  if (user?.role === "admin") {
    items.push({ href: `${API_URL}/admin/`, label: "Admin", icon: Shield, external: true });
  }

  function signOut() {
    logout();
    router.push("/");
  }

  const account = user ? (
    <div className="flex items-center gap-2">
      <span className="type-body-sm flex items-center gap-1.5 text-muted">
        <SquareUserRound className="h-4 w-4" aria-hidden />
        {user.first_name || user.email}
        <span className="rounded-full bg-sunken px-2 capitalize">{user.role}</span>
      </span>
      <button
        onClick={signOut}
        className="type-body-sm flex h-10 items-center gap-1.5 rounded-sm px-3 font-medium hover:bg-sunken"
      >
        <LogOut className="h-4 w-4" aria-hidden />
        Log out
      </button>
    </div>
  ) : (
    !loading && (
      <div className="flex items-center gap-2">
        <ButtonLink href="/login" variant="ghost">
          Log in
        </ButtonLink>
        <ButtonLink href="/register">Get started</ButtonLink>
      </div>
    )
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
      <Container className="flex h-16 items-center gap-4">
        <Link href="/" className="flex items-center gap-2" aria-label="PhotoSathi home">
          <span className="grid h-8 w-8 place-items-center rounded-sm bg-brand text-on-brand">
            <Camera className="h-[18px] w-[18px]" aria-hidden />
          </span>
          <span className="font-display text-lg font-bold">PhotoSathi</span>
        </Link>

        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
          {items.map((item) => (
            <NavLink key={item.href} item={item} />
          ))}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          <ThemeToggle />
          {account}
        </div>

        <button
          className="type-body-sm ml-auto flex h-10 items-center gap-2 rounded-sm px-3 font-medium hover:bg-sunken lg:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? (
            <X className="h-5 w-5" aria-hidden />
          ) : (
            <Menu className="h-5 w-5" aria-hidden />
          )}
          Menu
        </button>
      </Container>

      {menuOpen && (
        <div id="mobile-menu" className="border-t border-line bg-surface lg:hidden">
          <Container className="space-y-4 py-4">
            <nav aria-label="Main" className="grid gap-1">
              {items.map((item) => (
                <NavLink key={item.href} item={item} onClick={() => setMenuOpen(false)} />
              ))}
            </nav>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              {account}
              <ThemeToggle />
            </div>
          </Container>
        </div>
      )}
    </header>
  );
}
