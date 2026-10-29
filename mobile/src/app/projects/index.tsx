/**
 * Projects (D-044): every project you own, are hired on, or were asked to
 * join, plus the "Start a project" form for hirers. A project is one brief
 * that several people are hired into (for example a photographer, a
 * content creator and an editor for a product launch), with a group chat.
 */
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Badge, Button, Card, Empty, ErrorText, Field, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatNPR, PROJECT_STATUS } from "@/lib/format";
import { space } from "@/lib/theme";
import type { Project } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/** What the signed-in person is in this project, in words. */
const MY_ROLE: Record<Project["my_role"], string> = {
  owner: "Your project",
  member: "You're on the team",
  invited: "Request pending",
};

/**
 * The "Start a project" form. Only the title is required; the API checks
 * the shoot date is in the future (D-044) and the errors show per field.
 */
function NewProject({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [date, setDate] = useState("");
  const [district, setDistrict] = useState("");
  const [location, setLocation] = useState("");
  const [budget, setBudget] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setErrors({});
    try {
      const project = await api<Project>("/api/v1/projects/", {
        method: "POST",
        body: {
          title,
          brief,
          // Empty optional fields are left out rather than sent as "".
          ...(date ? { shoot_date: date } : {}),
          district,
          location,
          ...(budget ? { budget_npr: Number(budget) } : {}),
        },
      });
      router.push(`/projects/${project.id}`);
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <T variant="h3">Start a project</T>
      <Field label="Title" placeholder="e.g. Café launch campaign" value={title} onChangeText={setTitle} error={errors.title} />
      <Field
        label="Brief (optional)"
        multiline
        hint="What you need, the style, and what each person should deliver."
        value={brief}
        onChangeText={setBrief}
        error={errors.brief}
      />
      <Field label="Shoot date (optional)" hint="YYYY-MM-DD, after today" value={date} onChangeText={setDate} error={errors.shoot_date} />
      <Field label="District (optional)" hint="One of Nepal's 77 districts, e.g. Kaski" value={district} onChangeText={setDistrict} error={errors.district} />
      <Field label="Venue or address (optional)" value={location} onChangeText={setLocation} error={errors.location} />
      <Field
        label="Total budget in NPR (optional)"
        keyboardType="number-pad"
        value={budget}
        onChangeText={setBudget}
        error={errors.budget_npr}
      />
      <ErrorText message={errors.form} />
      <Button title="Create project" icon="folder-plus" onPress={create} loading={busy} disabled={!title.trim()} />
      <Button title="Cancel" variant="ghost" onPress={onClose} />
      <T variant="small" tone="muted">
        Next, hire people into it from their profiles. Each hire is a normal booking request.
      </T>
    </Card>
  );
}

/** One project in the list, with its status, team size and unread posts. */
function ProjectCard({ project }: { project: Project }) {
  const hired = project.team.filter((m) => m.hired).length;
  return (
    <Pressable onPress={() => router.push(`/projects/${project.id}`)} accessibilityRole="button">
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <T variant="h3" style={{ flex: 1 }}>
            {project.title}
          </T>
          {project.unread_count > 0 && <Badge label={`${project.unread_count} new`} tone="brand" />}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <Badge label={PROJECT_STATUS[project.status].label} tone={PROJECT_STATUS[project.status].tone} />
          <Badge label={MY_ROLE[project.my_role]} />
        </View>
        <T variant="small" tone="muted">
          {[
            project.shoot_date && formatDate(project.shoot_date),
            project.district,
            project.budget_npr !== null && `Budget ${formatNPR(project.budget_npr)}`,
          ]
            .filter(Boolean)
            .join(" · ") || "No date or place yet"}
        </T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Avatar name={project.owner.name} src={project.owner.avatar} size={28} />
          <T variant="small" tone="muted" style={{ flex: 1 }}>
            {project.my_role === "owner" ? "You" : project.owner.name} · {hired} hired
          </T>
        </View>
      </Card>
    </Pressable>
  );
}

function ProjectList() {
  const { user } = useAuth();
  const { data, loading, error } = useApi<Project[]>("/api/v1/projects/");
  const [creating, setCreating] = useState(false);
  // Clients and studios hire people, so only they can start a project (D-044).
  const canStart = user?.role === "client" || user?.creator_kind === "studio";

  return (
    <Screen>
      <T tone="muted">
        One brief, several people hired into it, and a group chat for everyone on the team.
      </T>
      {canStart && !creating && <Button title="Start a project" icon="plus" onPress={() => setCreating(true)} />}
      {creating && <NewProject onClose={() => setCreating(false)} />}
      <SectionTitle title="Your projects" />
      <ErrorText message={error} />
      {loading && !data && <Loading />}
      {data?.length === 0 && (
        <Empty
          icon="folder"
          title="No projects yet"
          text={
            canStart
              ? "Start a project, then hire a photographer, a content creator or an editor into it."
              : "When a client or studio hires you for a project, it appears here."
          }
        />
      )}
      {data?.map((project) => <ProjectCard key={project.id} project={project} />)}
    </Screen>
  );
}

export default function ProjectsScreen() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return user ? <ProjectList /> : <SignInPrompt what="your projects" />;
}
