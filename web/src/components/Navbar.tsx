"use client";
/**
 * Site header (D-028, restyled in D-033, D-034 and D-042): logo, a search
 * box and account actions on top; for signed-in people a second row of
 * section links (as on Upwork), so the top row never runs out of room;
 * and a row of shoot types on browsing pages. The current section is
 * underlined in blue. The look is PhotoSathi's own; no logos or wording
 * are copied.
 *
 * The header's height changes with these rows, so it publishes it as the
 * CSS variable --header-h; sticky panels use it to sit just below.
 *
 * Task-based labels, role-aware links (the server still checks every
 * permission), and a labelled menu on smaller screens (playbook §7).
 * "Projects" (D-044) sits next to Bookings, since a project groups bookings.
 */
import {
  BriefcaseBusiness,
  ListChecks,
  Calendar,
  Camera,
  ChartColumn,
  FolderKanban,
  Heart,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Shield,
  X,
  CalendarSearch,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { api, API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Category } from "@/lib/types";

import { useSidebarShown } from "./AppSidebar";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { NotificationBell } from "./NotificationBell";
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
  // The current section gets a blue underline, as on Indeed.
  const className = `type-body-sm flex h-10 items-center gap-2 rounded-md border-b-2 px-3 font-semibold whitespace-nowrap transition-colors ${
    active ? "border-brand text-brand-text" : "border-transparent text-ink hover:bg-sunken"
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
      <div className="flex h-11 min-w-0 flex-1 items-center rounded-md border border-line-strong bg-surface pl-3 pr-1 shadow-sm transition-colors focus-within:border-brand">
        <Search className="mr-2 h-4 w-4 shrink-0 text-muted" aria-hidden />
        <input
          id="header-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search creators"
          className="type-body-sm h-full min-w-0 flex-1 bg-transparent placeholder:text-muted focus:outline-none"
        />
        <button
          type="submit"
          className="type-body-sm h-9 shrink-0 rounded-sm bg-brand px-3.5 font-bold text-on-brand transition-colors hover:bg-brand-hover"
        >
          Search
        </button>
      </div>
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
      <Container wide>
        <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {categories.map((category) => (
            <li key={category.id} className="shrink-0">
              <Link
                href={`/creators?category=${category.slug}`}
                className="type-body-sm flex h-10 items-center border-b-2 border-transparent px-3 font-medium text-muted transition-colors hover:border-brand hover:text-ink"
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
  const sidebarShown = useSidebarShown();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // Tell sticky panels how tall the header is right now (--header-h):
  // after every render (rows appear on sign-in, menus, browsing pages)
  // and whenever its size changes for other reasons, e.g. wrapping text.
  const publishHeight = useCallback(() => {
    const header = headerRef.current;
    if (header) {
      document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`);
    }
  }, []);
  useEffect(publishHeight);
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const observer = new ResizeObserver(publishHeight);
    observer.observe(header);
    return () => observer.disconnect();
  }, [publishHeight]);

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

  const items: NavItem[] = [
    { href: "/creators", label: "Find creators", icon: Search },
    // D-068: who can take a given day (or several).
    { href: "/available", label: "Who's free", icon: CalendarSearch },
    // D-070: influencers for businesses.
    { href: "/influencers", label: "Influencers", icon: Sparkles },
  ];
  if (user) {
    items.push({ href: "/bookings", label: "Bookings", icon: Calendar });
    items.push({ href: "/projects", label: "Projects", icon: FolderKanban });
    items.push({ href: "/messages", label: "Messages", icon: MessageSquare });
    items.push({ href: "/saved", label: "Saved", icon: Heart });
    items.push({ href: "/insights", label: "Insights", icon: ChartColumn });
  }
  if (user?.role === "creator") {
    items.push({ href: "/dashboard", label: "My studio", icon: Camera });
    // D-078: the business manager and tasks studios give their team.
    items.push({ href: "/business", label: "Business manager", icon: BriefcaseBusiness });
    items.push({ href: "/my-tasks", label: "My tasks", icon: ListChecks });
  }
  if (user?.role === "admin") {
    items.push({ href: `${API_URL}/admin/`, label: "Admin", icon: Shield, external: true });
  }

  async function signOut() {
    await logout();
    router.push("/");
  }

  const account = user ? (
    <div className="flex shrink-0 items-center gap-2">
      <Link
        href="/account"
        className="type-body-sm flex shrink-0 items-center gap-2 rounded-md py-1 pr-2 pl-1 whitespace-nowrap text-muted hover:bg-sunken hover:text-ink"
      >
        <Avatar name={user.first_name || user.email} src={user.avatar} size="sm" />
        <span className="max-w-32 truncate">{user.first_name || user.email}</span>
        <span className="rounded-full bg-sunken px-2 capitalize">
          {user.creator_kind === "studio" ? "studio" : user.role}
        </span>
      </Link>
      <button
        onClick={signOut}
        className="type-body-sm flex h-10 shrink-0 items-center gap-1.5 rounded-md px-3 font-semibold whitespace-nowrap hover:bg-sunken"
      >
        <LogOut className="h-4 w-4" aria-hidden />
        Log out
      </button>
    </div>
  ) : (
    !loading && (
      <div className="flex shrink-0 items-center gap-1">
        <Link
          href="/register?role=creator"
          className="type-body-sm flex h-10 items-center rounded-md px-3 font-semibold whitespace-nowrap text-brand-text hover:bg-brand-soft lg:hidden xl:flex"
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
    <header ref={headerRef} className="sticky top-0 z-30 border-b border-line bg-surface">
      <Container wide className="flex h-[72px] items-center gap-2 sm:gap-5">
        <Link href="/" className="flex shrink-0 items-center" aria-label="PhotoSathi home">
          <Logo />
        </Link>

        <div className="hidden min-w-[240px] flex-1 lg:block">
          {showSearch && <HeaderSearch className="max-w-xl" />}
        </div>

        <div className="ml-auto hidden shrink-0 items-center gap-2 lg:flex">
          {!user && <NavLink item={items[0]} />}
          {/* Room for search first (D-074): these two join from 1280 px. */}
          {!user && (
            <span className="hidden items-center gap-2 xl:flex">
              <NavLink item={items[1]} />
              <NavLink item={items[2]} />
            </span>
          )}
          <ThemeToggle />
          {user && <NotificationBell />}
          {account}
        </div>

        {/* Phones: the main account action stays visible next to Menu. */}
        <div className="ml-auto flex shrink-0 items-center gap-1 lg:hidden">
          {user && <NotificationBell />}
          {user ? (
            <Link href="/account" className="rounded-full" aria-label="Your account">
              <Avatar name={user.first_name || user.email} src={user.avatar} size="sm" />
            </Link>
          ) : (
            !loading && (
              <>
                <ButtonLink href="/login" variant="ghost" size="sm">
                  Log in
                </ButtonLink>
                <ButtonLink href="/register" size="sm">
                  Join
                </ButtonLink>
              </>
            )
          )}
        </div>

        <button
          // Signed out, Who's free and Influencers are header links only from
          // 1280 px (D-074), so the Menu stays until then.
          className={`type-body-sm flex h-10 shrink-0 items-center gap-2 rounded-md px-2.5 font-semibold hover:bg-sunken ${user ? "lg:hidden" : "xl:hidden"}`}
          aria-expanded={menuOpen}
          aria-controls="site-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? (
            <X className="h-5 w-5" aria-hidden />
          ) : (
            <Menu className="h-5 w-5" aria-hidden />
          )}
          <span className="sr-only sm:not-sr-only">Menu</span>
        </button>
      </Container>

      {/* Signed-in sections get their own row on large screens, except
          where the side navigation (D-069) already lists them. */}
      {user && (
        <nav
          aria-label="Main"
          className={`hidden border-t border-line lg:block ${sidebarShown ? "xl:hidden" : ""}`}
        >
          <Container wide className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
            {items.map((item) => (
              <NavLink key={item.href} item={item} />
            ))}
          </Container>
        </nav>
      )}

      {menuOpen && (
        <div id="site-menu" className="border-t border-line bg-surface">
          <Container wide className="space-y-4 py-4">
            <HeaderSearch className="lg:hidden" />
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
