"use client";
/**
 * The notification bell in the header (D-060): a badge with the unread
 * count and a panel listing the newest notifications.
 *
 * It asks the API every 30 seconds while the tab is visible, and at once
 * when the person comes back to the tab, rather than keeping another
 * socket open per tab just for a badge. Tapping a line marks it read and
 * opens what it is about.
 */
import { Bell, CheckCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { AppNotification, NotificationList } from "@/lib/types";

const POLL_MS = 30_000;

/** The website page a notification opens. */
export function notificationHref(n: AppNotification): string {
  switch (n.target_type) {
    case "booking":
      return `/bookings/${n.target_id}`;
    case "conversation":
      return `/messages?c=${n.target_id}`;
    case "project":
      return `/projects/${n.target_id}`;
    case "invitation":
      return "/dashboard?tab=Studios";
    case "team":
      return "/dashboard?tab=Team";
    case "reviews":
      return `/creators/${n.target_id}#reviews`;
    case "followup":
      return "/business?tab=Tasks";
  }
}

export function NotificationBell() {
  const [data, setData] = useState<NotificationList | null>(null);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const load = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    api<NotificationList>("/api/v1/notifications/")
      .then(setData)
      .catch(() => {}); // Keep the last list; the next poll tries again.
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [load]);

  // Opening a page often reads notifications (a booking, a chat): refresh.
  useEffect(() => {
    setOpen(false);
    const timer = setTimeout(load, 1500);
    return () => clearTimeout(timer);
  }, [pathname, load]);

  // Close on Escape or a click outside the panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  async function markAllRead() {
    setData((d) => d && { unread: 0, results: d.results.map((n) => ({ ...n, is_read: true })) });
    await api("/api/v1/notifications/read/", { method: "POST" }).catch(() => {});
  }

  function markRead(n: AppNotification) {
    if (n.is_read) return;
    setData(
      (d) =>
        d && {
          unread: Math.max(0, d.unread - 1),
          results: d.results.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)),
        },
    );
    api(`/api/v1/notifications/${n.id}/read/`, { method: "POST" }).catch(() => {});
  }

  const unread = data?.unread ?? 0;

  return (
    <div ref={wrapperRef} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="notification-panel"
        className="relative grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink"
      >
        <Bell className="h-5 w-5" aria-hidden />
        <span className="sr-only">Notifications{unread > 0 ? `, ${unread} unread` : ""}</span>
        {unread > 0 && (
          <span
            aria-hidden
            className="type-caption absolute top-0.5 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 font-semibold text-on-brand"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id="notification-panel"
          className="fixed inset-x-3 top-[calc(var(--header-h,72px)-4px)] z-40 overflow-hidden rounded-md border border-line bg-surface shadow-lg sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="type-body font-semibold">Notifications</h2>
            {unread > 0 && (
              <button
                onClick={markAllRead}
                className="type-body-sm flex items-center gap-1 rounded-sm px-2 py-1 text-brand-text hover:bg-brand-soft"
              >
                <CheckCheck className="h-4 w-4" aria-hidden />
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-[min(70vh,28rem)] overflow-y-auto">
            {data === null && <li className="type-body-sm p-6 text-center text-muted">Loading…</li>}
            {data?.results.length === 0 && (
              <li className="p-6 text-center">
                <Bell className="mx-auto mb-2 h-8 w-8 text-muted" aria-hidden />
                <p className="type-body font-semibold">You&apos;re all caught up</p>
                <p className="type-body-sm mt-1 text-muted">
                  Booking updates and new messages will show up here.
                </p>
              </li>
            )}
            {data?.results.map((n) => (
              <li key={n.id}>
                <Link
                  href={notificationHref(n)}
                  onClick={() => markRead(n)}
                  className={`flex gap-3 border-b border-line px-4 py-3 last:border-b-0 hover:bg-sunken ${
                    n.is_read ? "" : "bg-brand-soft/60"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.is_read ? "bg-transparent" : "bg-brand"}`}
                  />
                  <span className="min-w-0">
                    <span
                      className={`type-body-sm block ${n.is_read ? "text-muted" : "font-semibold text-ink"}`}
                    >
                      {n.text}
                      {!n.is_read && <span className="sr-only"> (unread)</span>}
                    </span>
                    <span className="type-caption text-muted">{timeAgo(n.updated_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
