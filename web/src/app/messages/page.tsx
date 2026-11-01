"use client";
/**
 * Messages: inbox on the left, live chat on the right (README §3, D-019).
 *
 * History loads over REST; new messages arrive over a WebSocket. If the
 * socket is down, sending falls back to REST so no message is lost.
 * Either person can block the other (D-059); the message box is then
 * replaced by an explanation.
 */
import { ArrowLeft, Ban, Send, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { RequireUser } from "@/components/RequireUser";
import { Button, Container, ErrorText, Input, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { blockedNotice, useChatSocket } from "@/lib/chat";
import { formatDate, formatTime } from "@/lib/format";
import type { Conversation, Message, User } from "@/lib/types";

function Inbox({ user }: { user: User }) {
  const router = useRouter();
  const selected = Number(useSearchParams().get("c")) || null;
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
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
    if (message.sender !== user.id) {
      // Read on screen, so don't leave it in the bell either (D-060).
      api("/api/v1/notifications/read/", {
        method: "POST",
        body: { target_type: "conversation", target_id: message.conversation },
      }).catch(() => {});
    }
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !selected) return;
    setDraft("");
    setSendError(null);
    if (!send(body)) {
      // Socket down: save over REST instead.
      try {
        const saved = await api<Message>(`/api/v1/conversations/${selected}/messages/`, {
          method: "POST",
          body: { body },
        });
        setMessages((current) => [...current, saved]);
        loadInbox();
      } catch {
        // Give the text back so nothing typed is lost (playbook §9).
        setDraft(body);
        setSendError("Your message wasn't sent. Check your connection and press Send again.");
      }
    }
  }

  const active = conversations?.find((c) => c.id === selected);

  /** Block or unblock the other person, after a confirmation for blocking. */
  async function toggleBlock(conversation: Conversation) {
    const blocking = conversation.blocked !== "by_me";
    const name = conversation.other_party.name;
    if (
      blocking &&
      !window.confirm(
        `Block ${name}? Neither of you will be able to send messages until you unblock them.`,
      )
    ) {
      return;
    }
    try {
      const updated = await api<Conversation>(`/api/v1/conversations/${conversation.id}/block/`, {
        method: blocking ? "POST" : "DELETE",
      });
      setConversations(
        (current) => current?.map((c) => (c.id === updated.id ? updated : c)) ?? null,
      );
    } catch {
      setSendError("That didn't work. Check your connection and try again.");
    }
  }
  const notice = active ? blockedNotice(active.blocked, active.other_party.name) : null;

  return (
    <Container className="py-8">
      <h1 className="type-h1 mb-6">Messages</h1>
      <div className="grid h-[calc(100dvh-14rem)] min-h-[28rem] overflow-hidden rounded-md border border-line bg-surface md:grid-cols-[300px_1fr]">
        {/* On phones the inbox and the open chat take turns (playbook §5). */}
        <ul
          aria-label="Conversations"
          className={`overflow-y-auto border-line md:block md:border-r ${active ? "hidden" : "block"}`}
        >
          {conversations === null && (
            <li>
              <Loading />
            </li>
          )}
          {conversations?.length === 0 && (
            <li className="p-6">
              <p className="type-body font-semibold">No conversations yet</p>
              <p className="type-body-sm mt-1 text-muted">
                {user.role === "client"
                  ? "Open a creator's profile and press Message to ask a question."
                  : "When a client messages you, the conversation appears here."}
              </p>
            </li>
          )}
          {conversations?.map((conversation) => (
            <li key={conversation.id}>
              <button
                onClick={() => router.replace(`/messages?c=${conversation.id}`)}
                aria-current={conversation.id === selected ? "true" : undefined}
                className={`flex w-full items-center gap-3 border-b border-line p-4 text-left ${
                  conversation.id === selected ? "bg-brand-soft" : "hover:bg-sunken"
                }`}
              >
                <Avatar
                  name={conversation.other_party.name}
                  src={conversation.other_party.avatar}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2">
                    <span className="type-body truncate font-semibold">
                      {conversation.other_party.name}
                    </span>
                    {conversation.unread_count > 0 && (
                      <span className="type-body-sm rounded-full bg-brand px-2 font-semibold text-on-brand">
                        {conversation.unread_count}
                        <span className="sr-only"> unread</span>
                      </span>
                    )}
                  </span>
                  <span className="type-body-sm block truncate text-muted">
                    {conversation.last_message?.body ?? "No messages yet"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>

        <section className={`min-h-0 flex-col ${active ? "flex" : "hidden md:flex"}`}>
          {!active ? (
            <p className="type-body m-auto p-6 text-muted">Choose a conversation to read it.</p>
          ) : (
            <>
              <header className="flex items-center gap-3 border-b border-line px-3 py-2">
                <button
                  onClick={() => router.replace("/messages")}
                  className="grid h-10 w-10 place-items-center rounded-sm hover:bg-sunken md:hidden"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-5 w-5" aria-hidden />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="type-body truncate font-semibold">{active.other_party.name}</p>
                  {active.other_party.creator_profile_id && (
                    <Link
                      href={`/creators/${active.other_party.creator_profile_id}`}
                      className="type-body-sm text-brand-text hover:underline"
                    >
                      View profile
                    </Link>
                  )}
                </div>
                <span className="type-body-sm flex items-center gap-1.5 text-muted" role="status">
                  {state === "live" ? (
                    <Wifi className="h-4 w-4 text-success-text" aria-hidden />
                  ) : (
                    <WifiOff className="h-4 w-4" aria-hidden />
                  )}
                  {state === "live"
                    ? "Live"
                    : state === "connecting"
                      ? "Connecting…"
                      : "Reconnecting…"}
                </span>
                {active.blocked !== "by_them" && (
                  <button
                    onClick={() => toggleBlock(active)}
                    className="type-body-sm flex h-10 items-center gap-1.5 rounded-sm px-2 text-muted hover:bg-sunken hover:text-ink"
                  >
                    <Ban className="h-4 w-4" aria-hidden />
                    {active.blocked === "by_me" ? "Unblock" : "Block"}
                  </button>
                )}
              </header>
              <div className="flex-1 space-y-2 overflow-y-auto bg-page p-4" aria-live="polite">
                {messages.map((message, index) => {
                  const mine = message.sender === user.id;
                  const newDay =
                    index === 0 ||
                    formatDate(messages[index - 1].created_at) !== formatDate(message.created_at);
                  return (
                    <div key={message.id}>
                      {newDay && (
                        <p className="type-body-sm my-3 text-center text-muted">
                          {formatDate(message.created_at)}
                        </p>
                      )}
                      <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`type-body max-w-[80%] rounded-lg px-3.5 py-2 ${
                            mine ? "bg-brand text-on-brand" : "border border-line bg-surface"
                          }`}
                        >
                          <span className="sr-only">
                            {mine ? "You" : active.other_party.name}:{" "}
                          </span>
                          <p className="whitespace-pre-line break-words">{message.body}</p>
                          <p
                            className={`type-caption mt-0.5 text-right ${mine ? "opacity-80" : "text-muted"}`}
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
              {notice ? (
                <p
                  className="type-body-sm border-t border-line p-4 text-center text-muted"
                  role="status"
                >
                  {notice}
                </p>
              ) : (
                <form onSubmit={submit} className="space-y-2 border-t border-line p-3">
                  <ErrorText message={sendError} />
                  <div className="flex gap-2">
                    <label htmlFor="chat-input" className="sr-only">
                      Message {active.other_party.name}
                    </label>
                    <Input
                      id="chat-input"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Write a message"
                      maxLength={2000}
                      autoComplete="off"
                    />
                    <Button type="submit" icon={Send} disabled={!draft.trim()}>
                      Send
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </Container>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <RequireUser>{(user) => <Inbox user={user} />}</RequireUser>
    </Suspense>
  );
}
