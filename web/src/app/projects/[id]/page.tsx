"use client";
/**
 * One project (D-044): the brief, the team and the team's group chat.
 *
 * - The owner (a client or studio) can edit an open brief, mark it
 *   completed or cancel it, and jump to search to hire for each role.
 *   Hiring is a normal booking request with the project picked, so prices,
 *   payments and deliverables stay on each person's own booking.
 * - Hired members (booking confirmed or later) read the brief and team
 *   and use the group chat.
 * - Invitees (booking still pending) see the brief and team, and are told
 *   they join the chat once their booking is confirmed. The API enforces
 *   all of this; the page only avoids showing controls that would fail.
 *
 * The chat works like the one-to-one chat (D-019): history over REST, new
 * messages over a WebSocket, and REST when the socket is down.
 */
import {
  ArrowLeft,
  CalendarDays,
  CircleDashed,
  Clapperboard,
  Camera,
  CheckCircle2,
  Lock,
  MapPin,
  Megaphone,
  Pencil,
  Scissors,
  SearchX,
  Send,
  Wallet,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { ConfirmDialog } from "@/components/Dialog";
import { RequireUser } from "@/components/RequireUser";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  Container,
  EmptyState,
  ErrorText,
  Input,
  Loading,
} from "@/components/ui";
import { api, ApiError, fieldErrors } from "@/lib/api";
import { useProjectSocket } from "@/lib/chat";
import { formatDate, formatNPR, formatTime, PROJECT_ROLE_LABEL } from "@/lib/format";
import type { Choices, Project, ProjectMessage, User } from "@/lib/types";

import { BriefForm, MY_ROLE_LABEL, ProjectStatusBadge } from "../ProjectBits";
import { TeamSuggestions } from "./TeamSuggestions";

/** Search links for "Hire for this project", one per kind of work (D-043). */
const HIRE_LINKS = [
  { service: "content", label: "Content creator / influencer", icon: Megaphone },
  { service: "photo", label: "Photographer", icon: Camera },
  { service: "video", label: "Videographer", icon: Clapperboard },
  { service: "editing", label: "Editor", icon: Scissors },
];

/* ---------- Brief ---------- */

function BriefCard({
  project,
  choices,
  onChange,
}: {
  project: Project;
  choices: Choices | null;
  onChange: (project: Project) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"complete" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"complete" | "cancel" | null>(null);
  const owner = project.my_role === "owner";
  const open = project.status === "open";
  const place = [project.location, project.district].filter(Boolean).join(", ");

  /** Close the project as completed or cancelled (owner only, D-044). */
  async function close(action: "complete" | "cancel") {
    setConfirm(null);
    setBusy(action);
    setError(null);
    try {
      onChange(await api<Project>(`/api/v1/projects/${project.id}/${action}/`, { method: "POST" }));
    } catch (err) {
      const errors = fieldErrors(err);
      setError(errors.form ?? errors.status ?? "That didn't work. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (editing) {
    return (
      <Card className="space-y-4">
        <h2 className="type-h3">Edit the brief</h2>
        <BriefForm
          initial={project}
          choices={choices}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async (input) => {
            const saved = await api<Project>(`/api/v1/projects/${project.id}/`, {
              method: "PATCH",
              body: input,
            });
            onChange(saved);
            setEditing(false);
          }}
        />
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="type-h3">Brief</h2>
        {owner && open && (
          <Button variant="outline" size="sm" icon={Pencil} onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
      </div>
      {project.brief ? (
        <p className="type-body whitespace-pre-line break-words">{project.brief}</p>
      ) : (
        <p className="type-body text-muted">No brief written yet.</p>
      )}
      <dl className="grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="type-body-sm flex items-center gap-1.5 text-muted">
            <CalendarDays className="h-4 w-4" aria-hidden />
            Shoot date
          </dt>
          <dd className="type-body">
            {project.shoot_date ? formatDate(project.shoot_date) : "Not set"}
          </dd>
        </div>
        <div>
          <dt className="type-body-sm flex items-center gap-1.5 text-muted">
            <MapPin className="h-4 w-4" aria-hidden />
            Where
          </dt>
          <dd className="type-body break-words">{place || "Not set"}</dd>
        </div>
        <div>
          <dt className="type-body-sm flex items-center gap-1.5 text-muted">
            <Wallet className="h-4 w-4" aria-hidden />
            Budget
          </dt>
          <dd className="type-body tabular-nums">
            {project.budget_npr === null ? "Not set" : formatNPR(project.budget_npr)}
          </dd>
        </div>
      </dl>
      <ErrorText message={error} />
      {owner && open && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button
            variant="secondary"
            icon={CheckCircle2}
            loading={busy === "complete"}
            onClick={() => setConfirm("complete")}
          >
            Mark completed
          </Button>
          <Button
            variant="danger"
            icon={XCircle}
            loading={busy === "cancel"}
            onClick={() => setConfirm("cancel")}
          >
            Cancel project
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirm === "complete"}
        title="Mark this project completed?"
        body="The project closes and its brief can't be edited any more. Each person's booking, payments and deliverables stay as they are."
        confirmLabel="Mark completed"
        onConfirm={() => close("complete")}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === "cancel"}
        title="Cancel this project?"
        body="The project closes and you can't hire anyone else for it. Bookings already sent stay open; cancel each one from its booking page if you need to."
        confirmLabel="Cancel project"
        cancelLabel="Keep project"
        onConfirm={() => close("cancel")}
        onCancel={() => setConfirm(null)}
      />
    </Card>
  );
}

/* ---------- Team ---------- */

function TeamCard({ project }: { project: Project }) {
  const owner = project.my_role === "owner";
  return (
    <Card className="space-y-4">
      <h2 className="type-h3">Team</h2>
      {project.team.length === 0 ? (
        <p className="type-body text-muted">
          {owner
            ? "No one hired yet. Use the links below to find people for each role."
            : "No one else has been hired yet."}
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {project.team.map((member) => (
            <li
              key={`${member.creator_id}-${member.project_role}-${member.booking_id ?? ""}`}
              className="flex flex-wrap items-center gap-3 py-3"
            >
              <Avatar name={member.name} src={member.avatar} />
              <div className="min-w-0 flex-1 basis-40">
                <Link
                  href={`/creators/${member.creator_id}`}
                  className="type-body font-semibold break-words text-brand-text hover:underline"
                >
                  {member.name}
                </Link>
                <p className="type-body-sm text-muted">{PROJECT_ROLE_LABEL[member.project_role]}</p>
              </div>
              <span className="flex flex-wrap items-center gap-2">
                {member.hired ? (
                  <StatusBadge status={member.status} />
                ) : (
                  <Badge tone="warning" icon={CircleDashed}>
                    Invited
                  </Badge>
                )}
                {owner && member.booking_id && (
                  <Link
                    href={`/bookings/${member.booking_id}`}
                    className="type-body-sm font-semibold text-brand-text hover:underline"
                  >
                    Booking
                  </Link>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="type-body-sm text-muted">
        Prices stay private: each person only sees their own booking.
      </p>
    </Card>
  );
}

/** Owner-only quick links to search for each kind of creator (D-043, D-044). */
function HireCard({ project }: { project: Project }) {
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="type-h3">Hire for this project</h2>
        <p className="type-body-sm mt-1 text-muted">
          Pick someone from search and send a booking request. This project is chosen for you in the
          form.
        </p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {HIRE_LINKS.map(({ service, label, icon }) => (
          <li key={service}>
            <ButtonLink
              href={`/creators?service=${service}&project=${project.id}`}
              variant="outline"
              icon={icon}
              className="w-full"
            >
              <span className="truncate">{label}</span>
            </ButtonLink>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- Group chat ---------- */

function GroupChat({
  project,
  user,
  onActivity,
}: {
  project: Project;
  user: User;
  onActivity: () => void;
}) {
  const [messages, setMessages] = useState<ProjectMessage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(() => {
    setFailed(false);
    api<ProjectMessage[]>(`/api/v1/projects/${project.id}/messages/`)
      .then((history) => {
        setMessages(history);
        onActivity(); // Reading marks the chat read; refresh the unread count.
      })
      .catch(() => setFailed(true));
  }, [project.id, onActivity]);
  useEffect(loadHistory, [loadHistory]);

  // Reading the history over REST is what marks the chat read (D-044).
  // A message that arrives live while the chat is open has been seen, so
  // re-read quietly (once per burst) to keep the unread badges at zero.
  const markReadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(markReadTimer.current), []);
  function markReadSoon() {
    clearTimeout(markReadTimer.current);
    markReadTimer.current = setTimeout(() => {
      api<ProjectMessage[]>(`/api/v1/projects/${project.id}/messages/`)
        .then((history) =>
          // Keep any live message that arrived while this request ran.
          setMessages((current) => {
            const known = new Set(history.map((m) => m.id));
            return [...history, ...(current ?? []).filter((m) => !known.has(m.id))];
          }),
        )
        .catch(() => {});
    }, 1500);
  }

  const { state, send } = useProjectSocket(project.id, (message) => {
    setMessages((current) =>
      current?.some((m) => m.id === message.id) ? current : [...(current ?? []), message],
    );
    if (message.sender !== user.id) markReadSoon();
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    setSendError(null);
    if (send(body)) return;
    // Socket down: save over REST instead.
    try {
      const saved = await api<ProjectMessage>(`/api/v1/projects/${project.id}/messages/`, {
        method: "POST",
        body: { body },
      });
      setMessages((current) =>
        current?.some((m) => m.id === saved.id) ? current : [...(current ?? []), saved],
      );
    } catch (err) {
      // Give the text back so nothing typed is lost (playbook §9).
      setDraft(body);
      const errors = fieldErrors(err);
      setSendError(
        err instanceof ApiError
          ? (errors.form ?? errors.body ?? "Your message wasn't sent. Please try again.")
          : "Your message wasn't sent. Check your connection and press Send again.",
      );
    }
  }

  return (
    <section
      aria-labelledby="group-chat-heading"
      className="flex h-[32rem] flex-col overflow-hidden rounded-md border border-line bg-surface lg:h-[calc(100dvh-var(--header-h,72px)-4rem)] lg:max-h-[44rem]"
    >
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <h2 id="group-chat-heading" className="type-h4 min-w-0 flex-1">
          Group chat
        </h2>
        <span className="type-body-sm flex items-center gap-1.5 text-muted" role="status">
          {state === "live" ? (
            <Wifi className="h-4 w-4 text-success-text" aria-hidden />
          ) : (
            <WifiOff className="h-4 w-4" aria-hidden />
          )}
          {state === "live" ? "Live" : state === "connecting" ? "Connecting…" : "Reconnecting…"}
        </span>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto bg-page p-4" aria-live="polite">
        {failed && (
          <div className="space-y-3 text-center">
            <p className="type-body-sm text-muted">We couldn&apos;t load the chat.</p>
            <Button variant="secondary" size="sm" onClick={loadHistory}>
              Try again
            </Button>
          </div>
        )}
        {!failed && messages === null && <Loading label="Loading chat…" />}
        {messages?.length === 0 && (
          <p className="type-body-sm py-8 text-center text-muted">
            No messages yet. Everyone hired for this project can read and write here.
          </p>
        )}
        {messages?.map((message, index) => {
          const mine = message.sender === user.id;
          const newDay =
            index === 0 ||
            formatDate(messages[index - 1].created_at) !== formatDate(message.created_at);
          // Name and picture only when the sender changes, as in group chats.
          const newSender = newDay || messages[index - 1].sender !== message.sender;
          return (
            <div key={message.id}>
              {newDay && (
                <p className="type-body-sm my-3 text-center text-muted">
                  {formatDate(message.created_at)}
                </p>
              )}
              <div className={`flex items-end gap-2 ${mine ? "justify-end" : "justify-start"}`}>
                {!mine &&
                  (newSender ? (
                    <Avatar name={message.sender_name} src={message.sender_avatar} size="sm" />
                  ) : (
                    <span className="w-8 shrink-0" aria-hidden />
                  ))}
                <div
                  className={`type-body max-w-[80%] rounded-lg px-3.5 py-2 ${
                    mine ? "bg-brand text-on-brand" : "border border-line bg-surface"
                  }`}
                >
                  {!mine && newSender && (
                    <p className="type-body-sm font-semibold text-brand-text">
                      {message.sender_name}
                    </p>
                  )}
                  <span className="sr-only">{mine ? "You" : message.sender_name}: </span>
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
      <form onSubmit={submit} className="space-y-2 border-t border-line p-3">
        <ErrorText message={sendError} />
        <div className="flex gap-2">
          <label htmlFor="project-chat-input" className="sr-only">
            Message the {project.title} team
          </label>
          <Input
            id="project-chat-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write to the team"
            maxLength={2000}
            autoComplete="off"
            disabled={messages === null}
          />
          <Button type="submit" icon={Send} disabled={!draft.trim()}>
            Send
          </Button>
        </div>
      </form>
    </section>
  );
}

/** What an invitee sees instead of the chat (D-044). */
function ChatLocked() {
  return (
    <Card className="space-y-3">
      <h2 className="type-h4 flex items-center gap-2">
        <Lock className="h-4 w-4" aria-hidden />
        Group chat
      </h2>
      <p className="type-body text-muted">
        You can join the group chat once you accept your booking for this project.
      </p>
      <ButtonLink href="/bookings" variant="outline">
        Open my bookings
      </ButtonLink>
    </Card>
  );
}

/* ---------- Page ---------- */

function ProjectDetail({ user }: { user: User }) {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [missing, setMissing] = useState(false);
  const [choices, setChoices] = useState<Choices | null>(null);

  const load = useCallback(() => {
    api<Project>(`/api/v1/projects/${id}/`)
      .then(setProject)
      .catch(() => setMissing(true));
  }, [id]);
  useEffect(load, [load]);

  const isOwner = project?.my_role === "owner";
  useEffect(() => {
    if (!isOwner) return;
    api<Choices>("/api/v1/choices/")
      .then(setChoices)
      .catch(() => {});
  }, [isOwner]);

  if (missing) {
    return (
      <Container className="py-16">
        <EmptyState
          icon={SearchX}
          title="Project not found"
          text="It may belong to someone else, or the link is wrong."
          action={<ButtonLink href="/projects">Back to projects</ButtonLink>}
        />
      </Container>
    );
  }
  if (!project) return <Loading />;

  const inChat = project.my_role !== "invited";

  return (
    <Container className="py-8">
      <Link
        href="/projects"
        className="type-body-sm inline-flex min-h-10 items-center gap-1 text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        All projects
      </Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-h1 min-w-0 break-words">{project.title}</h1>
        <ProjectStatusBadge status={project.status} />
      </div>
      <p className="type-body mt-2 flex flex-wrap items-center gap-2 text-muted">
        <Avatar name={project.owner.name} src={project.owner.avatar} size="sm" />
        {project.my_role === "owner"
          ? "Your project"
          : `${MY_ROLE_LABEL[project.my_role]} · project by ${project.owner.name}`}
      </p>
      {project.status !== "open" && (
        <div className="mt-4">
          <Alert tone="info">
            This project is {project.status === "done" ? "completed" : "cancelled"}. Its brief
            can&apos;t be changed and no one else can be hired for it.
          </Alert>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_400px]">
        <div className="min-w-0 space-y-6">
          <BriefCard project={project} choices={choices} onChange={setProject} />
          <TeamCard project={project} />
          {isOwner && project.status === "open" && <TeamSuggestions project={project} />}
          {isOwner && project.status === "open" && <HireCard project={project} />}
        </div>
        <div className="min-w-0 lg:sticky lg:top-[calc(var(--header-h,72px)+1rem)] lg:self-start">
          {inChat ? <GroupChat project={project} user={user} onActivity={load} /> : <ChatLocked />}
        </div>
      </div>
    </Container>
  );
}

export default function ProjectPage() {
  return <RequireUser>{(user) => <ProjectDetail user={user} />}</RequireUser>;
}
