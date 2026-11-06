"use client";
/**
 * Live chat over a WebSocket (D-019), shared by the Messages page, the
 * floating chat dock (D-036) and project group chats (D-044).
 *
 * History loads over REST; new messages arrive over the socket. If the
 * socket is down, callers fall back to REST so no message is lost.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { API_URL, ensureFreshSession } from "./api";
import type { Message, ProjectMessage } from "./types";

export type SocketState = "connecting" | "live" | "offline";

/**
 * How long to wait before reconnect number `attempt` (0-based), in ms
 * (D-076): 1 s, 2 s, 4 s ... up to 30 s, each with up to a third added at
 * random. A fixed 3 s retry had every open tab hammer a restarting server
 * at the same moment; growing, spread-out waits let it come back.
 */
export function reconnectDelay(attempt: number): number {
  const base = Math.min(30_000, 1000 * 2 ** attempt);
  return base + Math.random() * (base / 3);
}

/**
 * Open a socket at `path` (e.g. `/ws/chat/4/`) and keep it open,
 * reconnecting after a drop. Every `{"type": "message"}` frame is passed
 * to `onMessage`. A null path means "no socket" (nothing selected yet).
 *
 * One generic hook, so one-to-one chats and group chats share the same
 * sign-in refresh and reconnect logic instead of two copies drifting apart.
 *
 * @returns the socket state and `send(body)`, which is false when the
 *   socket isn't open (the caller then saves over REST).
 */
export function useLiveSocket<T>(path: string | null, onMessage: (message: T) => void) {
  const [state, setState] = useState<SocketState>("offline");
  const socketRef = useRef<WebSocket | null>(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!path) return;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout>;
    let attempt = 0;

    async function connect() {
      setState("connecting");
      // Access cookies last 30 minutes; refresh first so the socket isn't
      // refused. The browser sends the httpOnly cookie with the handshake.
      const signedIn = await ensureFreshSession();
      if (stopped || !signedIn) return;
      // Same-origin in production (empty API_URL): use the page's own host.
      const base = API_URL || window.location.origin;
      const socket = new WebSocket(`${base.replace(/^http/, "ws")}${path}`);
      socketRef.current = socket;
      socket.onopen = () => {
        attempt = 0;
        setState("live");
      };
      socket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === "message") onMessageRef.current(data.message as T);
      };
      socket.onclose = () => {
        setState("offline");
        if (!stopped) retry = setTimeout(connect, reconnectDelay(attempt++));
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socketRef.current?.close();
    };
  }, [path]);

  const send = useCallback((body: string) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ body }));
      return true;
    }
    return false;
  }, []);

  return { state, send };
}

/** Open a socket to one conversation and keep it open; returns state + send(). */
export function useChatSocket(
  conversationId: number | null,
  onMessage: (message: Message) => void,
) {
  return useLiveSocket<Message>(conversationId ? `/ws/chat/${conversationId}/` : null, onMessage);
}

/**
 * Open a socket to one project's group chat (D-044). Pass null for people
 * who may not join it yet (invitees), so no doomed socket is opened.
 */
export function useProjectSocket(
  projectId: number | null,
  onMessage: (message: ProjectMessage) => void,
) {
  return useLiveSocket<ProjectMessage>(projectId ? `/ws/projects/${projectId}/` : null, onMessage);
}

/** Why the message box is hidden in a blocked conversation (D-059). */
export function blockedNotice(blocked: "by_me" | "by_them" | null, name: string): string | null {
  if (blocked === "by_me") return `You blocked ${name}. Unblock them to send messages again.`;
  if (blocked === "by_them") return "You can't send messages in this conversation.";
  return null;
}
