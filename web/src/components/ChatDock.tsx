"use client";
/**
 * Floating chat box (D-036), like the Messenger pop-up on Facebook and
 * Instagram: a round button in the bottom-right corner opens a small chat
 * window over any page, so people can read and answer messages without
 * leaving what they're looking at. On phones the window fills the screen.
 *
 * The window lists the PhotoSathi Helper (a rule-based assistant, see
 * lib/helper.ts) and, for signed-in people, their conversations. Chats use
 * the same REST + WebSocket API as the Messages page (D-019), so both stay
 * in step. Other components open a chat with `openChat(conversationId)`.
 *
 * Project group chats (D-044) are listed too, after the Helper. They open
 * on the project's own page, where the brief and team sit next to the
 * chat, rather than inside this small window.
 */
import {
  ArrowLeft,
  Bot,
  Maximize2,
  MessageCircle,
  Send,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { blockedNotice, useChatSocket } from "@/lib/chat";
import { useCompare } from "@/lib/compare";
import { formatTime } from "@/lib/format";
import { GREETING, type HelperLink, helperReply, STARTERS } from "@/lib/helper";
import type { Conversation, Message, Project, User } from "@/lib/types";

const OPEN_EVENT = "photosathi-open-chat";
const POLL_MS = 30_000;

/** Open the chat box at one conversation (e.g. from a profile's Message button). */
export function openChat(conversationId: number) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: conversationId }));
}

type View = { kind: "list" } | { kind: "helper" } | { kind: "chat"; id: number };

interface HelperMessage {
  id: number;
  from: "helper" | "me";
  text: string;
  links?: HelperLink[];
}

/* ---------- Shared pieces ---------- */

/** The Helper's round bot badge, sized like a person's picture. */
function BotAvatar() {
  return (
    <span
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-on-brand"
      aria-hidden
    >
      <Bot className="h-5 w-5" />
    </span>
  );
}

function Bubble({ mine, children }: { mine: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`type-body-sm max-w-[85%] rounded-lg px-3 py-2 ${
          mine ? "rounded-br-sm bg-brand text-on-brand" : "rounded-bl-sm bg-sunken text-ink"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

function Composer({
  label,
  disabled,
  onSend,
}: {
  label: string;
  disabled?: boolean;
  onSend: (text: string) => Promise<boolean> | boolean;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setError(null);
    if (!(await onSend(text))) {
      setDraft(text); // Keep what was typed (playbook §9).
      setError("Not sent. Check your connection and try again.");
    }
  }
  return (
    <form onSubmit={submit} className="border-t border-line p-2.5">
      {error && (
        <p role="alert" className="type-body-sm mb-2 px-1 text-danger-text">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <label htmlFor="dock-input" className="sr-only">
          {label}
        </label>
        <input
          id="dock-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Aa"
          maxLength={2000}
          autoComplete="off"
          disabled={disabled}
          className="type-body h-10 min-w-0 flex-1 rounded-full bg-sunken px-4 text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand/40"
        />
        <button
          type="submit"
          disabled={disabled || !draft.trim()}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-brand-text hover:bg-brand-soft disabled:opacity-40"
        >
          <Send className="h-5 w-5" aria-hidden />
          <span className="sr-only">Send</span>
        </button>
      </div>
    </form>
  );
}

function PanelHeader({
  title,
  subtitle,
  onBack,
  onClose,
  extra,
  avatar,
}: {
  title: string;
  subtitle?: React.ReactNode;
  onBack?: () => void;
  onClose: () => void;
  extra?: React.ReactNode;
  avatar?: React.ReactNode;
}) {
  return (
    <header className="flex items-center gap-2 border-b border-line px-2 py-2">
      {onBack && (
        <button
          onClick={onBack}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-brand-text hover:bg-sunken"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
          <span className="sr-only">Back to chats</span>
        </button>
      )}
      {avatar}
      <div className={`min-w-0 flex-1 ${onBack ? "" : "pl-2"}`}>
        <h2 className="type-body truncate font-bold">{title}</h2>
        {subtitle && <div className="type-caption truncate text-muted">{subtitle}</div>}
      </div>
      {extra}
      <button
        onClick={onClose}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink"
      >
        <X className="h-5 w-5" aria-hidden />
        <span className="sr-only">Close chat</span>
      </button>
    </header>
  );
}

/** A round group badge for a project chat, sized like a person's picture. */
function GroupAvatar() {
  return (
    <span
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text"
      aria-hidden
    >
      <Users className="h-5 w-5" />
    </span>
  );
}

/* ---------- Helper chat ---------- */

function HelperChat({
  messages,
  setMessages,
  onBack,
  onClose,
}: {
  messages: HelperMessage[];
  setMessages: React.Dispatch<React.SetStateAction<HelperMessage[]>>;
  onBack: () => void;
  onClose: () => void;
}) {
  const [thinking, setThinking] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, thinking]);

  async function ask(text: string) {
    setMessages((current) => [...current, { id: Date.now(), from: "me", text }]);
    setThinking(true);
    const reply = await helperReply(text);
    setThinking(false);
    setMessages((current) => [...current, { id: Date.now() + 1, from: "helper", ...reply }]);
    return true;
  }

  return (
    <>
      <PanelHeader
        title="PhotoSathi Helper"
        subtitle="Automatic answers · not a person"
        avatar={<BotAvatar />}
        onBack={onBack}
        onClose={onClose}
      />
      <div className="flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
        {messages.map((message) => (
          <div key={message.id} className="space-y-1.5">
            <Bubble mine={message.from === "me"}>
              <span className="sr-only">{message.from === "me" ? "You" : "Helper"}: </span>
              <p className="whitespace-pre-line break-words">{message.text}</p>
            </Bubble>
            {message.links && message.links.length > 0 && (
              <ul className="flex flex-col items-start gap-1.5 pl-1">
                {message.links.map((link) => (
                  <li key={link.href + link.label}>
                    <Link
                      href={link.href}
                      className="type-body-sm inline-flex min-h-9 items-center rounded-md border border-brand-text px-3 py-1 font-semibold text-brand-text hover:bg-brand-soft"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {thinking && (
          <p className="type-body-sm px-1 text-muted" role="status">
            Helper is typing…
          </p>
        )}
        {messages.length <= 1 && (
          <ul className="flex flex-wrap gap-1.5 pt-2" aria-label="Suggested questions">
            {STARTERS.map((starter) => (
              <li key={starter}>
                <button
                  onClick={() => ask(starter)}
                  className="type-body-sm rounded-full border border-line px-3 py-1.5 text-left hover:border-brand-text hover:text-brand-text"
                >
                  {starter}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div ref={bottomRef} />
      </div>
      <Composer label="Ask the PhotoSathi Helper" onSend={ask} />
    </>
  );
}

/* ---------- Conversation with a person ---------- */

function PersonChat({
  user,
  conversation,
  onBack,
  onClose,
  onChange,
}: {
  user: User;
  conversation: Conversation;
  onBack: () => void;
  onClose: () => void;
  onChange: () => void;
}) {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const name = conversation.other_party.name;

  useEffect(() => {
    setMessages(null);
    api<Message[]>(`/api/v1/conversations/${conversation.id}/messages/`)
      .then((history) => {
        setMessages(history);
        onChange(); // Opening marks messages read; refresh unread counts.
      })
      .catch(() => setMessages([]));
  }, [conversation.id, onChange]);

  const { state, send } = useChatSocket(conversation.id, (message) => {
    setMessages((current) =>
      current?.some((m) => m.id === message.id) ? current : [...(current ?? []), message],
    );
    onChange();
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  async function sendMessage(body: string) {
    if (send(body)) return true;
    try {
      const saved = await api<Message>(`/api/v1/conversations/${conversation.id}/messages/`, {
        method: "POST",
        body: { body },
      });
      setMessages((current) => [...(current ?? []), saved]);
      onChange();
      return true;
    } catch {
      return false;
    }
  }

  return (
    <>
      <PanelHeader
        title={name}
        avatar={<Avatar name={name} src={conversation.other_party.avatar} />}
        subtitle={
          <span className="inline-flex items-center gap-1">
            {state === "live" ? (
              <Wifi className="h-3 w-3 text-success-text" aria-hidden />
            ) : (
              <WifiOff className="h-3 w-3" aria-hidden />
            )}
            {state === "live" ? "Live" : "Connecting…"}
            {conversation.other_party.creator_profile_id && (
              <>
                {" · "}
                <Link
                  href={`/creators/${conversation.other_party.creator_profile_id}`}
                  className="text-brand-text hover:underline"
                >
                  Profile
                </Link>
              </>
            )}
          </span>
        }
        onBack={onBack}
        onClose={onClose}
        extra={
          <Link
            href={`/messages?c=${conversation.id}`}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink"
          >
            <Maximize2 className="h-4 w-4" aria-hidden />
            <span className="sr-only">Open in Messages</span>
          </Link>
        }
      />
      <div className="flex-1 space-y-1.5 overflow-y-auto p-3" aria-live="polite">
        {messages === null && <p className="type-body-sm p-4 text-center text-muted">Loading…</p>}
        {messages?.length === 0 && (
          <p className="type-body-sm p-4 text-center text-muted">
            Say hello to {name.split(" ")[0]}.
          </p>
        )}
        {messages?.map((message) => {
          const mine = message.sender === user.id;
          return (
            <Bubble key={message.id} mine={mine}>
              <span className="sr-only">{mine ? "You" : name}: </span>
              <p className="whitespace-pre-line break-words">{message.body}</p>
              <p className={`type-caption mt-0.5 text-right ${mine ? "opacity-80" : "text-muted"}`}>
                {formatTime(message.created_at)}
              </p>
            </Bubble>
          );
        })}
        <div ref={bottomRef} />
      </div>
      {/* Blocked (D-059): explain instead of offering a box that can't send. */}
      {conversation.blocked ? (
        <p className="type-body-sm border-t border-line p-3 text-center text-muted" role="status">
          {blockedNotice(conversation.blocked, name)}
        </p>
      ) : (
        <Composer label={`Message ${name}`} onSend={sendMessage} disabled={messages === null} />
      )}
    </>
  );
}

/* ---------- The dock ---------- */

export function ChatDock() {
  const { user } = useAuth();
  const pathname = usePathname();
  const { picks } = useCompare();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ kind: "list" });
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [helperMessages, setHelperMessages] = useState<HelperMessage[]>([
    { id: 0, from: "helper", ...GREETING },
  ]);

  const loadConversations = useCallback(() => {
    if (!user) return;
    api<Conversation[]>("/api/v1/conversations/")
      .then(setConversations)
      .catch(() => {});
    // Group chats the person can use: owners and hired members (D-044).
    api<Project[]>("/api/v1/projects/")
      .then((all) => setProjects(all.filter((p) => p.my_role !== "invited")))
      .catch(() => {});
  }, [user]);

  // Keep the unread badge current without a socket per conversation.
  useEffect(() => {
    if (!user) {
      setConversations(null);
      setProjects([]);
      return;
    }
    loadConversations();
    const timer = setInterval(loadConversations, POLL_MS);
    return () => clearInterval(timer);
  }, [user, loadConversations]);

  // Other components ask the dock to open a conversation.
  useEffect(() => {
    function onOpen(event: Event) {
      const id = (event as CustomEvent<number>).detail;
      loadConversations();
      setView({ kind: "chat", id });
      setOpen(true);
    }
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [loadConversations]);

  // Escape closes the window, as with other pop-ups.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // The Messages page already is a full chat screen.
  if (pathname.startsWith("/messages")) return null;

  const unread =
    (conversations?.reduce((sum, c) => sum + c.unread_count, 0) ?? 0) +
    projects.reduce((sum, p) => sum + p.unread_count, 0);
  const raised = picks.length > 0 && !pathname.startsWith("/compare");
  const active = view.kind === "chat" ? conversations?.find((c) => c.id === view.id) : undefined;
  const close = () => setOpen(false);
  const toList = () => setView({ kind: "list" });

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className={`fixed right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-brand text-on-brand shadow-md transition-[bottom,background-color] hover:bg-brand-hover sm:right-6 ${
            raised ? "bottom-28 sm:bottom-24" : "bottom-4 sm:bottom-6"
          }`}
        >
          <MessageCircle className="h-6 w-6" aria-hidden />
          <span className="sr-only">
            Open chats{unread > 0 ? `, ${unread} unread message${unread === 1 ? "" : "s"}` : ""}
          </span>
          {unread > 0 && (
            <span
              aria-hidden
              className="type-caption absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger-text px-1 font-bold text-white ring-2 ring-surface"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label="Chats"
          className={`fixed inset-0 z-50 flex flex-col overflow-hidden bg-surface sm:inset-auto sm:right-6 sm:h-[560px] sm:w-[370px] sm:rounded-lg sm:border sm:border-line sm:shadow-md ${
            raised
              ? "sm:bottom-24 sm:max-h-[calc(100dvh-12rem)]"
              : "sm:bottom-6 sm:max-h-[calc(100dvh-7rem)]"
          }`}
        >
          {view.kind === "helper" ? (
            <HelperChat
              messages={helperMessages}
              setMessages={setHelperMessages}
              onBack={toList}
              onClose={close}
            />
          ) : view.kind === "chat" && user && active ? (
            <PersonChat
              user={user}
              conversation={active}
              onBack={toList}
              onClose={close}
              onChange={loadConversations}
            />
          ) : (
            <>
              <PanelHeader
                title="Chats"
                onClose={close}
                extra={
                  user && (
                    <Link
                      href="/messages"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink"
                    >
                      <Maximize2 className="h-4 w-4" aria-hidden />
                      <span className="sr-only">Open Messages page</span>
                    </Link>
                  )
                }
              />
              <ul className="flex-1 overflow-y-auto p-1.5" aria-label="Conversations">
                <li>
                  <button
                    onClick={() => setView({ kind: "helper" })}
                    className="flex w-full items-center gap-3 rounded-md p-2.5 text-left hover:bg-sunken"
                  >
                    <BotAvatar />
                    <span className="min-w-0 flex-1">
                      <span className="type-body flex items-center gap-1.5 font-semibold">
                        PhotoSathi Helper
                        <Sparkles className="h-3.5 w-3.5 text-brand-text" aria-hidden />
                      </span>
                      <span className="type-body-sm block truncate text-muted">
                        Find creators or ask how things work
                      </span>
                    </span>
                  </button>
                </li>
                {projects.map((project) => (
                  <li key={`project-${project.id}`}>
                    <Link
                      href={`/projects/${project.id}`}
                      onClick={close}
                      className="flex w-full items-center gap-3 rounded-md p-2.5 text-left hover:bg-sunken"
                    >
                      <GroupAvatar />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`type-body block truncate ${
                            project.unread_count > 0 ? "font-bold" : "font-semibold"
                          }`}
                        >
                          {project.title}
                        </span>
                        <span
                          className={`type-body-sm block truncate ${
                            project.unread_count > 0 ? "font-semibold text-ink" : "text-muted"
                          }`}
                        >
                          {project.last_message
                            ? `${project.last_message.sender === user?.id ? "You" : project.last_message.sender_name.split(" ")[0]}: ${project.last_message.body}`
                            : "Group chat · no messages yet"}
                        </span>
                      </span>
                      {project.unread_count > 0 && (
                        <span className="h-3 w-3 shrink-0 rounded-full bg-brand" aria-hidden />
                      )}
                      {project.unread_count > 0 && (
                        <span className="sr-only">{project.unread_count} unread</span>
                      )}
                    </Link>
                  </li>
                ))}
                {!user && (
                  <li className="m-2 rounded-md bg-sunken p-4">
                    <p className="type-body-sm">
                      Log in to message creators and studios from here.
                    </p>
                    <Link
                      href="/login"
                      className="type-body-sm mt-2 inline-flex h-9 items-center rounded-md bg-brand px-3.5 font-bold text-on-brand hover:bg-brand-hover"
                    >
                      Log in
                    </Link>
                  </li>
                )}
                {user && conversations === null && (
                  <li className="type-body-sm p-4 text-muted">Loading chats…</li>
                )}
                {user && conversations?.length === 0 && (
                  <li className="type-body-sm p-4 text-muted">
                    {user.role === "client"
                      ? "No chats yet. Open a creator's profile and press Message."
                      : "No chats yet. When a client messages you, it shows up here."}
                  </li>
                )}
                {conversations?.map((conversation) => (
                  <li key={conversation.id}>
                    <button
                      onClick={() => setView({ kind: "chat", id: conversation.id })}
                      className="flex w-full items-center gap-3 rounded-md p-2.5 text-left hover:bg-sunken"
                    >
                      <Avatar
                        name={conversation.other_party.name}
                        src={conversation.other_party.avatar}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`type-body block truncate ${
                            conversation.unread_count > 0 ? "font-bold" : "font-semibold"
                          }`}
                        >
                          {conversation.other_party.name}
                        </span>
                        <span
                          className={`type-body-sm block truncate ${
                            conversation.unread_count > 0 ? "font-semibold text-ink" : "text-muted"
                          }`}
                        >
                          {conversation.last_message?.body ?? "No messages yet"}
                        </span>
                      </span>
                      {conversation.unread_count > 0 && (
                        <span className="h-3 w-3 shrink-0 rounded-full bg-brand" aria-hidden />
                      )}
                      {conversation.unread_count > 0 && (
                        <span className="sr-only">{conversation.unread_count} unread</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  );
}
