/**
 * One project (D-044): the brief, the owner's Mark completed / Cancel
 * buttons, the team with each person's role and booking status, "Hire for
 * this project" shortcuts into Discover, and the group chat.
 *
 * The group chat works like the 1-to-1 chat (D-019): history over REST,
 * new posts live over a WebSocket that carries the access token as
 * `?token=` (D-029), and a REST fallback when the socket is down. Only the
 * owner and hired people can read it; someone whose request is still
 * pending ("invited") sees the brief and team with a notice instead.
 */
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert as NativeAlert, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";

import { TeamSuggestions } from "@/components/Assistant";
import { Avatar } from "@/components/Avatar";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, Badge, Button, Card, ErrorText, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { api, API_URL, fieldErrors, freshAccessToken, reconnectDelay } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatNPR, formatTime, PROJECT_ROLE_LABEL, PROJECT_STATUS } from "@/lib/format";
import { radius, space, type, usePalette } from "@/lib/theme";
import type { Project, ProjectMessage } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/** Services a project owner can hire for, as Discover's `service` filter (D-043). */
const HIRE_FOR = [
  { service: "content", label: "Content creator" },
  { service: "photo", label: "Photographer" },
  { service: "video", label: "Videographer" },
  { service: "editing", label: "Editor" },
];

/** What the owner's buttons do, said before they press "yes". */
const CONFIRM = {
  complete: {
    title: "Mark completed",
    body: "The project is closed and no one else can be hired into it. The group chat stays readable.",
  },
  cancel: {
    title: "Cancel project",
    body: "The project is closed for everyone on the team. Bookings already made are not cancelled.",
  },
};

/**
 * "Are you sure?" with the impact explained. React Native's Alert does
 * nothing in the web preview, so the browser's confirm is used there
 * (same as the booking screen).
 */
function confirm(title: string, body: string): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(window.confirm(`${title}? ${body}`));
  return new Promise((resolve) =>
    NativeAlert.alert(title, body, [
      { text: "Go back", style: "cancel", onPress: () => resolve(false) },
      { text: title, style: "destructive", onPress: () => resolve(true) },
    ]),
  );
}

/**
 * The project's group chat. Keeps a socket open while shown and
 * reconnects after drops; the server only lets the owner and hired people
 * connect (D-044).
 */
function GroupChat({ projectId }: { projectId: string }) {
  const { user } = useAuth();
  const c = usePalette();
  const [messages, setMessages] = useState<ProjectMessage[] | null>(null);
  const [draft, setDraft] = useState("");
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const socket = useRef<WebSocket | null>(null);

  // History over REST; loading it also marks the posts as read.
  useEffect(() => {
    api<ProjectMessage[]>(`/api/v1/projects/${projectId}/messages/`)
      .then(setMessages)
      .catch((err) => {
        setMessages([]);
        setError(fieldErrors(err).form ?? "We couldn't load the group chat.");
      });
  }, [projectId]);

  useEffect(() => {
    let stopped = false;
    let retry: ReturnType<typeof setTimeout>;
    let attempt = 0;
    async function connect() {
      const token = await freshAccessToken();
      if (stopped || !token) return;
      const ws = new WebSocket(`${API_URL.replace(/^http/, "ws")}/ws/projects/${projectId}/?token=${token}`);
      socket.current = ws;
      ws.onopen = () => {
        attempt = 0;
        setLive(true);
      };
      ws.onmessage = (event) => {
        const data = JSON.parse(String(event.data));
        if (data.type === "message") {
          // The sender gets their own post back too; skip duplicates.
          setMessages((current) =>
            current?.some((m) => m.id === data.message.id) ? current : [...(current ?? []), data.message],
          );
        }
      };
      ws.onclose = (event) => {
        setLive(false);
        // 4403 = the server refused this person (no longer on the team);
        // retrying would only be refused again, so sending falls back to REST.
        if (!stopped && event.code !== 4403) retry = setTimeout(connect, reconnectDelay(attempt++));
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket.current?.close();
    };
  }, [projectId]);

  async function send() {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    setError(null);
    if (socket.current?.readyState === WebSocket.OPEN) {
      socket.current.send(JSON.stringify({ body }));
      return;
    }
    setBusy(true);
    try {
      const saved = await api<ProjectMessage>(`/api/v1/projects/${projectId}/messages/`, {
        method: "POST",
        body: { body },
      });
      setMessages((current) => [...(current ?? []), saved]);
    } catch (err) {
      setDraft(body); // Keep what was typed.
      setError(fieldErrors(err).form ?? "Your message wasn't sent. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SectionTitle
        title="Group chat"
        right={
          <T variant="small" tone="muted">
            {live ? "Live" : "Connecting…"}
          </T>
        }
      />
      {messages === null && <Loading label="Loading the chat…" />}
      {messages?.length === 0 && (
        <T tone="muted">No posts yet. Say hello to the team and share the plan.</T>
      )}
      {messages?.map((message) => {
        const mine = message.sender === user?.id;
        return (
          <View
            key={message.id}
            style={{ flexDirection: mine ? "row-reverse" : "row", alignItems: "flex-end", gap: space.sm }}
          >
            {/* Several people talk here, so each post shows who wrote it. */}
            {!mine && <Avatar name={message.sender_name} src={message.sender_avatar} size={32} />}
            <View
              style={{
                maxWidth: "78%",
                backgroundColor: mine ? c.brand : c.surface,
                borderColor: c.line,
                borderWidth: mine ? 0 : 1,
                borderRadius: radius.lg,
                paddingHorizontal: space.md,
                paddingVertical: space.sm,
              }}
            >
              {!mine && (
                <T variant="small" bold>
                  {message.sender_name}
                </T>
              )}
              <T tone={mine ? "onBrand" : "ink"}>{message.body}</T>
              <T variant="caption" tone={mine ? "onBrand" : "muted"} style={{ textAlign: "right", opacity: 0.85 }}>
                {formatTime(message.created_at)}
              </T>
            </View>
          </View>
        );
      })}
      <ErrorText message={error} />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Write to the team"
          placeholderTextColor={c.muted}
          accessibilityLabel="Message the project team"
          maxLength={2000}
          multiline
          style={[
            type.body,
            {
              flex: 1,
              minHeight: 48,
              borderWidth: 1,
              borderColor: c.lineStrong,
              borderRadius: radius.sm,
              paddingHorizontal: space.md,
              paddingVertical: space.sm,
              color: c.ink,
              backgroundColor: c.surface,
            },
          ]}
        />
        <Button title="Send" onPress={send} loading={busy} disabled={!draft.trim()} />
      </View>
    </>
  );
}

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = usePalette();
  const { data: project, setData, loading, error } = useApi<Project>(`/api/v1/projects/${id}/`);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (loading && !project) return <Loading />;
  if (!project) {
    return (
      <Screen>
        <ErrorText message={error ?? "Project not found."} />
      </Screen>
    );
  }

  const isOwner = project.my_role === "owner";
  const open = project.status === "open";
  const status = PROJECT_STATUS[project.status];

  /** Run the owner's complete / cancel action after a confirm. */
  async function run(action: "complete" | "cancel") {
    if (!(await confirm(CONFIRM[action].title, CONFIRM[action].body))) return;
    setBusy(action);
    setActionError(null);
    try {
      setData(await api<Project>(`/api/v1/projects/${id}/${action}/`, { method: "POST" }));
    } catch (err) {
      // "Already closed" comes back under `status`, not as a general error.
      const errors = fieldErrors(err);
      setActionError(errors.form ?? errors.status ?? "That didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.page }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={90}
    >
      <Screen>
        <Stack.Screen options={{ title: project.title }} />
        <View style={{ gap: space.sm }}>
          <T variant="h1">{project.title}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <Badge label={status.label} tone={status.tone} />
            {!isOwner && <Badge label={`By ${project.owner.name}`} />}
          </View>
        </View>

        <Card>
          <T>{project.brief || "No brief yet."}</T>
          <T variant="small" tone="muted">
            {project.shoot_date ? `Shoot on ${formatDate(project.shoot_date)}` : "No shoot date yet"}
          </T>
          {Boolean(project.location || project.district) && (
            <T variant="small" tone="muted">
              {[project.location, project.district].filter(Boolean).join(", ")}
            </T>
          )}
          {project.budget_npr !== null && <T variant="small">Budget: {formatNPR(project.budget_npr)}</T>}
        </Card>

        {isOwner && open && (
          <Card>
            <ErrorText message={actionError} />
            <Button
              title="Mark completed"
              icon="check-circle"
              variant="secondary"
              onPress={() => run("complete")}
              loading={busy === "complete"}
            />
            <Button title="Cancel project" variant="danger" onPress={() => run("cancel")} loading={busy === "cancel"} />
          </Card>
        )}

        <SectionTitle title="Team" />
        {project.team.length === 0 ? (
          <T tone="muted">
            {isOwner ? "No one hired yet. Use the buttons below to find people." : "No one hired yet."}
          </T>
        ) : (
          project.team.map((member) => (
            <Pressable
              key={`${member.creator_id}-${member.booking_id ?? member.project_role}`}
              // The owner opens the hiring booking; others open the profile.
              onPress={() =>
                router.push(member.booking_id ? `/booking/${member.booking_id}` : `/creator/${member.creator_id}`)
              }
              accessibilityRole="button"
            >
              <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                <Avatar name={member.name} src={member.avatar} />
                <View style={{ flex: 1, gap: 4 }}>
                  <T bold>{member.name}</T>
                  <T variant="small" tone="muted">
                    {PROJECT_ROLE_LABEL[member.project_role]}
                  </T>
                  <StatusBadge status={member.status} />
                </View>
              </Card>
            </Pressable>
          ))
        )}

        {/* D-077: roles and free creators read from the brief. */}
        {isOwner && open && <TeamSuggestions projectId={project.id} />}

        {isOwner && open && (
          <>
            <SectionTitle title="Hire for this project" />
            <T variant="small" tone="muted">
              Opens Discover with that service. On a profile, the request is already set to this project.
            </T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {HIRE_FOR.map((option) => (
                <Button
                  key={option.service}
                  title={option.label}
                  icon="user-plus"
                  variant="secondary"
                  onPress={() => router.push(`/?service=${option.service}&project=${project.id}`)}
                />
              ))}
            </View>
          </>
        )}

        {project.my_role === "invited" ? (
          <Alert tone="info">You can join the group chat once your booking is confirmed.</Alert>
        ) : (
          <GroupChat projectId={String(project.id)} />
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
