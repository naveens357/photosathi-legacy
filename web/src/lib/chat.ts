"use client";
/**
 * Live chat over a WebSocket (D-019), shared by the Messages page and the
 * floating chat dock (D-036).
 *
 * History loads over REST; new messages arrive over the socket. If the
 * socket is down, callers fall back to REST so no message is lost.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { API_URL, ensureFreshSession } from "./api";
import type { Message } from "./types";

export type SocketState = "connecting" | "live" | "offline";

/** Open a socket to one conversation and keep it open; returns state + send(). */
export function useChatSocket(
  conversationId: number | null,
  onMessage: (message: Message) => void,
) {
  const [state, setState] = useState<SocketState>("offline");
  const socketRef = useRef<WebSocket | null>(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!conversationId) return;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout>;

    async function connect() {
      setState("connecting");
      // Access cookies last 30 minutes; refresh first so the socket isn't
      // refused. The browser sends the httpOnly cookie with the handshake.
      const signedIn = await ensureFreshSession();
      if (stopped || !signedIn) return;
      // Same-origin in production (empty API_URL): use the page's own host.
      const base = API_URL || window.location.origin;
      const url = `${base.replace(/^http/, "ws")}/ws/chat/${conversationId}/`;
      const socket = new WebSocket(url);
      socketRef.current = socket;
      socket.onopen = () => setState("live");
      socket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === "message") onMessageRef.current(data.message as Message);
      };
      socket.onclose = () => {
        setState("offline");
        if (!stopped) retry = setTimeout(connect, 3000);
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socketRef.current?.close();
    };
  }, [conversationId]);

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
