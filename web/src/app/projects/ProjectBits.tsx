"use client";
/**
 * Small pieces shared by the projects list and a project's page (D-044):
 * the project status badge, the viewer's role, the stacked team pictures
 * and the brief form used both to start a project and to edit one.
 *
 * Kept next to the pages rather than in components/ because nothing else
 * on the site shows projects.
 */
import { Ban, CheckCircle2, CircleDot } from "lucide-react";
import { useState } from "react";

import { Avatar } from "@/components/Avatar";
import { Badge, Button, ErrorText, Field, Input, Select, Textarea } from "@/components/ui";
import { fieldErrors } from "@/lib/api";
import { tomorrowISO } from "@/lib/format";
import type { Choices, Project, User } from "@/lib/types";

/** True for accounts that may start projects: clients and studios (D-044). */
export function canHire(user: User): boolean {
  return user.role === "client" || user.creator_kind === "studio";
}

const STATUS = {
  open: { tone: "info", icon: CircleDot, label: "Open" },
  done: { tone: "success", icon: CheckCircle2, label: "Completed" },
  cancelled: { tone: "neutral", icon: Ban, label: "Cancelled" },
} as const;

/** Project status with an icon and words, never colour alone (playbook §4). */
export function ProjectStatusBadge({ status }: { status: Project["status"] }) {
  const { tone, icon, label } = STATUS[status];
  return (
    <Badge tone={tone} icon={icon}>
      {label}
    </Badge>
  );
}

/** The viewer's place in the project, in plain words. */
export const MY_ROLE_LABEL: Record<Project["my_role"], string> = {
  owner: "Your project",
  member: "You're on the team",
  invited: "You're invited",
};

/** Up to five overlapping team pictures, then "+N". Names are listed elsewhere. */
export function TeamAvatars({ team }: { team: Project["team"] }) {
  if (team.length === 0) return <span className="type-body-sm text-muted">No one hired yet</span>;
  const shown = team.slice(0, 5);
  return (
    <span className="flex items-center">
      <span className="flex -space-x-2">
        {shown.map((member) => (
          <Avatar
            key={`${member.creator_id}-${member.project_role}`}
            name={member.name}
            src={member.avatar}
            size="sm"
            className="ring-2 ring-surface"
          />
        ))}
      </span>
      <span className="type-body-sm ml-2 text-muted">
        {team.length} {team.length === 1 ? "person" : "people"}
      </span>
    </span>
  );
}

/** The fields a project owner sets; the API checks every one again. */
export interface BriefInput {
  title: string;
  brief: string;
  shoot_date: string | null;
  district: string;
  location: string;
  budget_npr: number | null;
}

/**
 * Form for a project's brief: start a new project or edit an open one.
 * Everything typed stays put if saving fails, and each error is shown by
 * its field (playbook §8, §9).
 */
export function BriefForm({
  initial,
  choices,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Project;
  choices: Choices | null;
  submitLabel: string;
  onSubmit: (input: BriefInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [brief, setBrief] = useState(initial?.brief ?? "");
  const [shootDate, setShootDate] = useState(initial?.shoot_date ?? "");
  const [district, setDistrict] = useState(initial?.district ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [budget, setBudget] = useState(
    initial?.budget_npr === null || initial?.budget_npr === undefined
      ? ""
      : String(initial.budget_npr),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setErrors({});
        try {
          await onSubmit({
            title,
            brief,
            shoot_date: shootDate || null,
            district,
            location,
            budget_npr: budget ? Number(budget) : null,
          });
        } catch (err) {
          setErrors(fieldErrors(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field
        label="Project name"
        required
        hint="For example: Café opening reels, March"
        error={errors.title}
      >
        <Input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field
        label="Brief"
        hint="What you need, the style you like and where it will be posted. Everyone you hire can read it."
        error={errors.brief}
      >
        <Textarea
          maxLength={3000}
          rows={4}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Shoot date" hint="Optional." error={errors.shoot_date}>
          <Input
            type="date"
            min={tomorrowISO()}
            value={shootDate}
            onChange={(e) => setShootDate(e.target.value)}
          />
        </Field>
        <Field
          label="Budget in NPR"
          hint="Optional. Everyone on the project can see it."
          error={errors.budget_npr}
        >
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </Field>
        <Field label="District" hint="Optional." error={errors.district}>
          <Select value={district} onChange={(e) => setDistrict(e.target.value)}>
            <option value="">Not set</option>
            {choices &&
              Object.entries(choices.districts).map(([province, districts]) => (
                <optgroup key={province} label={`${province} Province`}>
                  {districts.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </optgroup>
              ))}
          </Select>
        </Field>
        <Field
          label="Venue or area"
          hint="Optional. For example: Jhamsikhel"
          error={errors.location}
        >
          <Input value={location} onChange={(e) => setLocation(e.target.value)} />
        </Field>
      </div>
      <ErrorText message={errors.form} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
