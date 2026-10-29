"use client";
/**
 * "Projects" (D-044): every project the person owns, is hired on, or is
 * invited to, plus a form to start one for clients and studios.
 *
 * A project is one brief that several creators are hired into (for
 * example a content creator, a photographer and an editor for a café
 * launch), each through their own normal booking, with a group chat for
 * the hired team. The API decides who sees what; this page only lists it.
 */
import { CalendarDays, ChevronRight, FolderKanban, MapPin, Plus, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import { Badge, Button, Card, Container, EmptyState, Loading, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Choices, Project, User } from "@/lib/types";

import { BriefForm, canHire, MY_ROLE_LABEL, ProjectStatusBadge, TeamAvatars } from "./ProjectBits";

/** One project in the list; the whole row opens the project. */
function ProjectRow({ project }: { project: Project }) {
  const place = [project.location, project.district].filter(Boolean).join(", ");
  return (
    <li>
      <Link
        href={`/projects/${project.id}`}
        className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4 hover:bg-sunken sm:p-5"
      >
        <div className="min-w-0 flex-1 basis-60 space-y-1">
          <p className="type-body flex flex-wrap items-center gap-2 font-semibold">
            <span className="min-w-0 break-words">{project.title}</span>
            {project.unread_count > 0 && (
              <Badge tone="brand">
                {project.unread_count} new message{project.unread_count === 1 ? "" : "s"}
              </Badge>
            )}
          </p>
          <p className="type-body-sm flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
            <span>{MY_ROLE_LABEL[project.my_role]}</span>
            {project.my_role !== "owner" && <span>by {project.owner.name}</span>}
            <span className="flex items-center gap-1">
              <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
              {project.shoot_date ? formatDate(project.shoot_date) : "Date not set"}
            </span>
            {place && (
              <span className="flex min-w-0 items-center gap-1">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">{place}</span>
              </span>
            )}
          </p>
        </div>
        <TeamAvatars team={project.team} />
        <span className="flex items-center gap-2">
          <ProjectStatusBadge status={project.status} />
          <ChevronRight className="h-4 w-4 text-muted" aria-hidden />
        </span>
      </Link>
    </li>
  );
}

function ProjectList({ user }: { user: User }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const hirer = canHire(user);

  const load = useCallback(() => {
    setFailed(false);
    api<Project[]>("/api/v1/projects/")
      .then(setProjects)
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  // Districts for the "Start a project" form, as on the other forms.
  useEffect(() => {
    if (!hirer) return;
    api<Choices>("/api/v1/choices/")
      .then(setChoices)
      .catch(() => {});
  }, [hirer]);

  return (
    <Container className="py-8">
      <PageHeader
        title="Projects"
        description={
          hirer
            ? "Hire several creators for one job, like a content creator, a photographer and an editor, and talk to them together."
            : "Projects you've been hired on or invited to, with the team's group chat."
        }
        actions={
          hirer &&
          !creating && (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              Start a project
            </Button>
          )
        }
      />

      {creating && (
        <Card className="mb-8 max-w-2xl space-y-4">
          <h2 className="type-h3">Start a project</h2>
          <p className="type-body-sm text-muted">
            Write the brief once. Then hire people for it from their profiles; each one gets their
            own booking, and everyone confirmed joins the project&apos;s group chat.
          </p>
          <BriefForm
            choices={choices}
            submitLabel="Create project"
            onCancel={() => setCreating(false)}
            onSubmit={async (input) => {
              const project = await api<Project>("/api/v1/projects/", {
                method: "POST",
                body: input,
              });
              router.push(`/projects/${project.id}`);
            }}
          />
        </Card>
      )}

      {failed && (
        <EmptyState
          icon={WifiOff}
          title="We couldn't load your projects"
          text="Check your connection and try again."
          action={<Button onClick={load}>Try again</Button>}
        />
      )}
      {!failed && projects === null && <Loading />}
      {projects?.length === 0 && !creating && (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          text={
            hirer
              ? "Start a project to hire a team for one job and keep everyone in one group chat."
              : "When a client or studio hires you for one of their projects, it appears here."
          }
          action={
            hirer && (
              <Button icon={Plus} onClick={() => setCreating(true)}>
                Start a project
              </Button>
            )
          }
        />
      )}
      {projects && projects.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface">
          {projects.map((project) => (
            <ProjectRow key={project.id} project={project} />
          ))}
        </ul>
      )}
    </Container>
  );
}

export default function ProjectsPage() {
  return <RequireUser>{(user) => <ProjectList user={user} />}</RequireUser>;
}
