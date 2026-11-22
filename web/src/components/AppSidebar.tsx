"use client";
/**
 * The side navigation for signed-in pages (D-069), in the style of
 * Upwork's: the person's picture, name and account type at the top, one
 * row per section with an icon, and a button to fold it down to icons
 * only (remembered in this browser).
 *
 * Shown on extra-large screens only, so pages laid out for the full width
 * at the large breakpoint keep their room; smaller screens keep the
 * header's links and Menu. The home page and the sign-in pages stay full
 * width, so it isn't shown there.
 */
import {
  BriefcaseBusiness,
  ListChecks,
  CalendarDays,
  CalendarSearch,
  Camera,
  ChartColumn,
  ChevronRight,
  FolderKanban,
  Heart,
  type LucideIcon,
  MessageSquare,
  MessageSquareQuote,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Shield,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";

import { Avatar } from "./Avatar";

const FOLDED_KEY = "photosathi:sidebar-folded";
// Pages that stay full width: the landing page and sign-in pages.
const FULL_WIDTH = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

interface Item {
  href: string;
  label: string;
  icon: LucideIcon;
  external?: boolean;
}

/** Whether the side navigation shows on this page for this person. */
export function useSidebarShown(): boolean {
  const { user } = useAuth();
  const pathname = usePathname();
  return Boolean(user) && pathname !== "/" && !FULL_WIDTH.some((p) => pathname.startsWith(p));
}

export function AppSidebar() {
  const { user } = useAuth();
  const pathname = usePathname();
  const shown = useSidebarShown();
  const [folded, setFolded] = useState(false);

  useEffect(() => {
    try {
      setFolded(localStorage.getItem(FOLDED_KEY) === "1");
    } catch {
      // Storage blocked: start unfolded.
    }
  }, []);

  function toggle() {
    setFolded((value) => {
      try {
        localStorage.setItem(FOLDED_KEY, value ? "0" : "1");
      } catch {
        // Storage blocked: the choice lasts for this page only.
      }
      return !value;
    });
  }

  if (!shown || !user) return null;

  const hires = user.role === "client" || user.creator_kind === "studio";
  const items: Item[] = [
    { href: "/creators", label: "Find creators", icon: Search },
    { href: "/available", label: "Who's free", icon: CalendarSearch },
    { href: "/influencers", label: "Influencers", icon: Sparkles },
    { href: "/bookings", label: "Bookings", icon: CalendarDays },
    ...(hires ? [{ href: "/quotes", label: "Price requests", icon: MessageSquareQuote }] : []),
    { href: "/projects", label: "Projects", icon: FolderKanban },
    { href: "/messages", label: "Messages", icon: MessageSquare },
    { href: "/saved", label: "Saved", icon: Heart },
    { href: "/insights", label: "Insights", icon: ChartColumn },
    ...(user.role === "creator"
      ? [
          { href: "/dashboard", label: "My studio", icon: Camera },
          // D-078: the business manager and tasks studios give their team.
          { href: "/business", label: "Business manager", icon: BriefcaseBusiness },
          { href: "/my-tasks", label: "My tasks", icon: ListChecks },
        ]
      : []),
    ...(user.role === "admin"
      ? [{ href: `${API_URL}/admin/`, label: "Admin", icon: Shield, external: true }]
      : []),
  ];
  const name = user.first_name ? `${user.first_name} ${user.last_name}`.trim() : user.email;
  const kind =
    user.role === "admin"
      ? "Admin"
      : user.creator_kind === "studio"
        ? "Studio"
        : user.role === "creator"
          ? "Creator"
          : "Client";

  return (
    <aside
      aria-label="Your sections"
      className={`sticky top-[var(--header-h,72px)] hidden h-[calc(100dvh-var(--header-h,72px))] shrink-0 flex-col border-r border-line bg-sunken/60 py-4 transition-[width] duration-300 ease-standard xl:flex ${
        folded ? "w-[76px] px-2" : "w-64 px-3"
      }`}
    >
      <div className={`flex items-center ${folded ? "flex-col gap-3" : "gap-2"}`}>
        <Link
          // D-071: one page per person: creators manage everything in My studio.
          href={user.role === "creator" ? "/dashboard" : "/account"}
          className={`flex min-w-0 flex-1 items-center gap-3 rounded-md p-2 hover:bg-surface ${
            folded ? "justify-center" : ""
          }`}
          title={folded ? name : undefined}
        >
          <Avatar name={user.first_name || user.email} src={user.avatar} size="sm" />
          {!folded && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] leading-5 font-semibold">{name}</span>
                <span className="block text-[13px] leading-5 text-muted">{kind}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
            </>
          )}
        </Link>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={folded}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink"
        >
          {folded ? (
            <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden />
          ) : (
            <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden />
          )}
          <span className="sr-only">{folded ? "Show labels" : "Icons only"}</span>
        </button>
      </div>

      <div className="my-3 h-px bg-line" />

      <nav className="flex-1 space-y-0.5 overflow-y-auto">
        {items.map((item) => {
          const active = !item.external && pathname.startsWith(item.href);
          const Icon = item.icon;
          const className = `flex h-11 items-center gap-3 rounded-md text-[15px] transition-colors ${
            folded ? "justify-center" : "px-3"
          } ${active ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink/85 hover:bg-surface"}`;
          const content = (
            <>
              <Icon className={`h-5 w-5 shrink-0 ${active ? "text-brand-text" : ""}`} aria-hidden />
              {folded ? <span className="sr-only">{item.label}</span> : item.label}
            </>
          );
          return item.external ? (
            <a key={item.href} href={item.href} className={className} title={item.label}>
              {content}
            </a>
          ) : (
            <Link
              key={item.href}
              href={item.href}
              className={className}
              aria-current={active ? "page" : undefined}
              title={folded ? item.label : undefined}
            >
              {content}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
