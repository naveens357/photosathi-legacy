"use client";
/**
 * Messages: inbox on the left, live chat on the right (README §3, D-019).
 *
 * History loads over REST; new messages arrive over a WebSocket. If the
 * socket is down, sending falls back to REST so no message is lost.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import { Button, Container, Input } from "@/components/ui";
import { api, API_URL, ensureFreshToken } from "@/lib/api";
import { formatDate, formatTime, initials } from "@/lib/format";
import type { Conversation, Message, User } from "@/lib/types";

type SocketState = "connecting" | "live" | "offline";

/** Open a socket to one conversation and keep it open; returns state + send(). */
function useChatSocket(conversationId: number | null, onMessage: (message: Message) => void) {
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
      // Access tokens last 30 minutes; refresh first so the socket isn't refused.
      const token = await ensureFreshToken();
      if (stopped || !token) return;
      const url = `${API_URL.replace(/^http/, "ws")}/ws/chat/${conversationId}/?token=${token}`;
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

function Inbox({ user }: { user: User }) {
  const router = useRouter();
  const selected = Number(useSearchParams().get("c")) || null;
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadInbox = useCallback(() => {
    api<Conversation[]>("/api/v1/conversations/")
      .then(setConversations)
      .catch(() => setConversations([]));
  }, []);
  useEffect(loadInbox, [loadInbox]);

  useEffect(() => {
    if (!selected) return;
    setMessages([]);
    api<Message[]>(`/api/v1/conversations/${selected}/messages/`)
      .then((history) => {
        setMessages(history);
        loadInbox(); // Opening marks messages read; refresh unread counts.
      })
      .catch(() => setMessages([]));
  }, [selected, loadInbox]);

  const { state, send } = useChatSocket(selected, (message) => {
    setMessages((current) =>
      current.some((m) => m.id === message.id) ? current : [...current, message],
    );
    loadInbox();
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !selected) return;
    setDraft("");
    if (!send(body)) {
      // Socket down: save over REST instead.
      const saved = await api<Message>(`/api/v1/conversations/${selected}/messages/`, {
        method: "POST",
        body: { body },
      });
      setMessages((current) => [...current, saved]);
      loadInbox();
    }
  }

  const active = conversations?.find((c) => c.id === selected);

  return (
    <Container className="py-8">
      <h1 className="mb-4 text-2xl font-bold">Messages</h1>
      <div className="grid h-[70vh] overflow-hidden rounded-xl border border-line bg-white md:grid-cols-[300px_1fr]">
        <ul className="overflow-y-auto border-r border-line">
          {conversations?.length === 0 && (
            <li className="p-6 text-sm text-muted">
              No conversations yet.
              {user.role === "client" && (
                <>
                  {" "}
                  Open a creator&apos;s profile and press <strong>Message</strong>.
                </>
              )}
            </li>
          )}
          {conversations?.map((conversation) => (
            <li key={conversation.id}>
              <button
                onClick={() => router.replace(`/messages?c=${conversation.id}`)}
                className={`flex w-full items-center gap-3 border-b border-line p-3 text-left ${
                  conversation.id === selected ? "bg-brand-50" : "hover:bg-stone-50"
                }`}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-600">
                  {initials(conversation.other_party.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2">
                    <span className="truncate font-medium">{conversation.other_party.name}</span>
                    {conversation.unread_count > 0 && (
                      <span className="rounded-full bg-brand-500 px-2 text-xs text-white">
                        {conversation.unread_count}
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-sm text-muted">
                    {conversation.last_message?.body ?? "No messages yet"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>

        <section className="flex min-h-0 flex-col">
          {!active ? (
            <p className="m-auto p-6 text-sm text-muted">Choose a conversation.</p>
          ) : (
            <>
              <header className="flex items-center justify-between border-b border-line p-3">
                <div>
                  <p className="font-semibold">{active.other_party.name}</p>
                  {active.other_party.creator_profile_id && (
                    <Link
                      href={`/creators/${active.other_party.creator_profile_id}`}
                      className="text-xs text-brand-600 hover:underline"
                    >
                      View profile
                    </Link>
                  )}
                </div>
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      state === "live"
                        ? "bg-emerald-500"
                        : state === "connecting"
                          ? "bg-amber-400"
                          : "bg-stone-300"
                    }`}
                  />
                  {state === "live" ? "Live" : state === "connecting" ? "Connecting…" : "Offline"}
                </span>
              </header>
              <div className="flex-1 space-y-2 overflow-y-auto bg-paper p-4">
                {messages.map((message, index) => {
                  const mine = message.sender === user.id;
                  const newDay =
                    index === 0 ||
                    formatDate(messages[index - 1].created_at) !== formatDate(message.created_at);
                  return (
                    <div key={message.id}>
                      {newDay && (
                        <p className="my-3 text-center text-xs text-muted">
                          {formatDate(message.created_at)}
                        </p>
                      )}
                      <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${
                            mine ? "bg-brand-500 text-white" : "border border-line bg-white"
                          }`}
                        >
                          <p className="whitespace-pre-line">{message.body}</p>
                          <p
                            className={`mt-0.5 text-right text-[10px] ${mine ? "text-white/70" : "text-muted"}`}
                          >
                            {formatTime(message.created_at)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
              <form onSubmit={submit} className="flex gap-2 border-t border-line p-3">
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message…"
                  maxLength={2000}
                  aria-label="Message"
                />
                <Button disabled={!draft.trim()}>Send</Button>
              </form>
            </>
          )}
        </section>
      </div>
    </Container>
  );
}

export default function MessagesPage() {
  return (
    <Suspense>
      <RequireUser>{(user) => <Inbox user={user} />}</RequireUser>
    </Suspense>
  );
}
