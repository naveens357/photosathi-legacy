"use client";
/**
 * Site header (D-028): logo, a search box, account actions, and a row of
 * shoot types on browsing pages. The pattern (search in the header, a
 * category row, a clear "join" action) follows common marketplace
 * headers; the look is PhotoSathi's own (D-023).
 *
 * Task-based labels, role-aware links (the server still checks every
 * permission), and a labelled menu on smaller screens (playbook §7).
 */
import {
  Calendar,
  Camera,
  ChartColumn,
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

import { api, API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Category } from "@/lib/types";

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
  const className = `type-body-sm flex h-10 items-center gap-2 rounded-sm px-3 font-medium whitespace-nowrap ${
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

/** Search box that sends people to the creator search page. */
function HeaderSearch({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  return (
    <form
      role="search"
      className={`flex min-w-0 ${className}`}
      onSubmit={(event) => {
        event.preventDefault();
        router.push(`/creators${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
      }}
    >
      <label htmlFor="header-search" className="sr-only">
        Search creators
      </label>
      <input
        id="header-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="What are you shooting? e.g. wedding in Pokhara"
        className="type-body-sm h-10 min-w-0 flex-1 rounded-l-sm border border-r-0 border-line-strong bg-surface px-3 placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
      />
      <button
        type="submit"
        aria-label="Search"
        className="grid h-10 w-11 shrink-0 place-items-center rounded-r-sm bg-ink text-page hover:opacity-90"
      >
        <Search className="h-4 w-4" aria-hidden />
      </button>
    </form>
  );
}

/** Horizontal row of shoot types, like a marketplace category bar. */
function CategoryBar() {
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => {
    api<Category[]>("/api/v1/categories/")
      .then(setCategories)
      .catch(() => {});
  }, []);
  if (categories.length === 0) return null;
  return (
    <nav aria-label="Shoot types" className="border-t border-line">
      <Container>
        <ul className="flex gap-1 overflow-x-auto py-1 [scrollbar-width:none]">
          {categories.map((category) => (
            <li key={category.id} className="shrink-0">
              <Link
                href={`/creators?category=${category.slug}`}
                className="type-body-sm flex h-9 items-center rounded-sm px-3 text-muted hover:bg-sunken hover:text-ink"
              >
                {category.name}
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </nav>
  );
}

export function Navbar() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Close the menu whenever the page changes.
  useEffect(() => setMenuOpen(false), [pathname]);

  // On the home page the hero has its own big search box, so the header
  // search appears only once the hero has scrolled away.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 420);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isHome = pathname === "/";
  const showSearch = !isHome || scrolled;
  const showCategories = isHome || pathname === "/creators";

  const items: NavItem[] = [{ href: "/creators", label: "Find creators", icon: Search }];
  if (user) {
    items.push({ href: "/bookings", label: "Bookings", icon: Calendar });
    items.push({ href: "/messages", label: "Messages", icon: MessageSquare });
    items.push({ href: "/insights", label: "Insights", icon: ChartColumn });
  }
  if (user?.role === "creator") {
    items.push({ href: "/dashboard", label: "My studio", icon: Camera });
  }
  if (user?.role === "admin") {
    items.push({ href: `${API_URL}/admin/`, label: "Admin", icon: Shield, external: true });
  }

  async function signOut() {
    await logout();
    router.push("/");
  }

  const account = user ? (
    <div className="flex items-center gap-2">
      <span className="type-body-sm flex items-center gap-1.5 text-muted">
        <SquareUserRound className="h-4 w-4" aria-hidden />
        <span className="max-w-32 truncate">{user.first_name || user.email}</span>
        <span className="rounded-full bg-sunken px-2 capitalize">
          {user.creator_kind === "studio" ? "studio" : user.role}
        </span>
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
      <div className="flex items-center gap-1">
        <Link
          href="/register?role=creator"
          className="type-body-sm hidden h-10 items-center rounded-sm px-3 font-medium whitespace-nowrap hover:bg-sunken sm:flex"
        >
          List your work
        </Link>
        <ButtonLink href="/login" variant="ghost">
          Log in
        </ButtonLink>
        <ButtonLink href="/register">Join</ButtonLink>
      </div>
    )
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
      <Container className="flex h-16 items-center gap-4">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="PhotoSathi home">
          <span className="grid h-8 w-8 place-items-center rounded-sm bg-brand text-on-brand">
            <Camera className="h-[18px] w-[18px]" aria-hidden />
          </span>
          <span className="font-display text-lg font-bold">PhotoSathi</span>
        </Link>

        <div className="hidden min-w-0 flex-1 md:block">
          {showSearch && <HeaderSearch className="max-w-md" />}
        </div>

        {/* Signed-in sections sit in the header on wide screens. */}
        {user && (
          <nav aria-label="Main" className="hidden items-center gap-1 2xl:flex">
            {items.map((item) => (
              <NavLink key={item.href} item={item} />
            ))}
          </nav>
        )}
        <div className="ml-auto hidden items-center gap-2 lg:flex">
          {!user && <NavLink item={items[0]} />}
          <ThemeToggle />
          {account}
        </div>

        <button
          className={`type-body-sm ml-auto flex h-10 items-center gap-2 rounded-sm px-3 font-medium hover:bg-sunken lg:ml-0 ${
            user ? "2xl:hidden" : "lg:hidden"
          }`}
          aria-expanded={menuOpen}
          aria-controls="site-menu"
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
        <div id="site-menu" className="border-t border-line bg-surface">
          <Container className="space-y-4 py-4">
            <HeaderSearch className="md:hidden" />
            <nav aria-label="Main" className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <NavLink key={item.href} item={item} onClick={() => setMenuOpen(false)} />
              ))}
            </nav>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 lg:hidden">
              {account}
              <ThemeToggle />
            </div>
          </Container>
        </div>
      )}

      {showCategories && <CategoryBar />}
    </header>
  );
}
