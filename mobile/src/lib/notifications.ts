/**
 * The unread notification count behind the bell in the top bar (D-060).
 *
 * One shared count for the whole app: the bell shows it, and the
 * Notifications screen refreshes it after marking lines read. It is
 * fetched every 30 seconds while the app is open and in front, and at
 * once when the app comes back to the front; no socket is kept open just
 * for a badge.
 */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { api } from "./api";
import type { AppNotification, NotificationList } from "./types";

const POLL_MS = 30_000;

let unread = 0;
const listeners = new Set<(count: number) => void>();

function publish(count: number) {
  unread = count;
  listeners.forEach((listener) => listener(count));
}

/** Ask the API for the newest list; also updates the shared count. */
export async function fetchNotifications(): Promise<NotificationList> {
  const list = await api<NotificationList>("/api/v1/notifications/");
  publish(list.unread);
  return list;
}

/** Re-read the count now, ignoring network errors (the next poll retries). */
export function refreshUnread() {
  fetchNotifications().catch(() => {});
}

/** The shared unread count, polled while `enabled` (signed in). */
export function useUnreadCount(enabled: boolean): number {
  const [count, setCount] = useState(unread);
  useEffect(() => {
    if (!enabled) return;
    listeners.add(setCount);
    refreshUnread();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") refreshUnread();
    }, POLL_MS);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshUnread();
    });
    return () => {
      listeners.delete(setCount);
      clearInterval(timer);
      sub.remove();
    };
  }, [enabled]);
  return enabled ? count : 0;
}

/** Mark one line read (when tapped); the badge drops at once. */
export function markRead(notification: AppNotification) {
  if (notification.is_read) return;
  publish(Math.max(0, unread - 1));
  api(`/api/v1/notifications/${notification.id}/read/`, { method: "POST" }).catch(() => {});
}

/** Mark everything read. */
export async function markAllRead() {
  publish(0);
  await api("/api/v1/notifications/read/", { method: "POST" }).catch(() => {});
}

/** Open the screen a notification is about. */
export function openNotification(n: AppNotification) {
  markRead(n);
  switch (n.target_type) {
    case "booking":
      router.push(`/booking/${n.target_id}`);
      break;
    case "conversation":
      router.push(`/chat/${n.target_id}`);
      break;
    case "project":
      router.push(`/projects/${n.target_id}`);
      break;
    case "invitation":
      router.push("/studio/invitations");
      break;
    case "team":
      router.push("/studio/team");
      break;
    case "reviews":
      router.push(`/creator/${n.target_id}`);
      break;
    case "followup":
      router.push("/business/tasks");
      break;
  }
}
