/**
 * Messages tab: the inbox of conversations (D-019), with project group
 * chats (D-044) listed above them so a busy team chat isn't missed.
 */
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Badge, Button, Card, Empty, ErrorText, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { space, usePalette } from "@/lib/theme";
import type { Conversation, Project } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/**
 * Group chats of the projects the person can talk in (owner or hired;
 * pending invitees can't read the chat yet, so they're left out).
 */
function ProjectChats() {
  const c = usePalette();
  const { data } = useApi<Project[]>("/api/v1/projects/");
  const chats = data?.filter((p) => p.my_role !== "invited") ?? [];
  if (chats.length === 0) return null;
  return (
    <>
      <SectionTitle
        title="Projects"
        right={<Button title="All" variant="ghost" onPress={() => router.push("/projects")} />}
      />
      {chats.map((project) => (
        <Pressable key={project.id} onPress={() => router.push(`/projects/${project.id}`)} accessibilityRole="button">
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <Feather name="users" size={18} color={c.muted} />
              <T bold style={{ flex: 1 }}>
                {project.title}
              </T>
              {project.unread_count > 0 && <Badge label={`${project.unread_count} new`} tone="brand" />}
            </View>
            <T variant="small" tone="muted" numberOfLines={1}>
              {project.last_message
                ? `${project.last_message.sender_name}: ${project.last_message.body}`
                : "No posts yet"}
            </T>
          </Card>
        </Pressable>
      ))}
      <SectionTitle title="Conversations" />
    </>
  );
}

function Inbox() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi<Conversation[]>("/api/v1/conversations/");
  return (
    <Screen onRefresh={reload} refreshing={loading && !!data}>
      <Pressable onPress={() => router.push("/helper")} accessibilityRole="button">
        <Card>
          <T bold>PhotoSathi Helper</T>
          <T variant="small" tone="muted">
            Automatic answers: find creators or ask how things work
          </T>
        </Card>
      </Pressable>
      <ProjectChats />
      <ErrorText message={error} />
      {loading && !data && <Loading />}
      {data?.length === 0 && (
        <Empty
          icon="message-square"
          title="No conversations yet"
          text={
            user?.role === "creator" && user.creator_kind !== "studio"
              ? "When a client messages you, it appears here."
              : "Open a creator's profile and tap Message."
          }
        />
      )}
      {data?.map((conversation) => (
        <Pressable key={conversation.id} onPress={() => router.push(`/chat/${conversation.id}`)} accessibilityRole="button">
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <Avatar name={conversation.other_party.name} src={conversation.other_party.avatar} />
              <T bold style={{ flex: 1 }}>
                {conversation.other_party.name}
              </T>
              {conversation.unread_count > 0 && <Badge label={`${conversation.unread_count} new`} tone="brand" />}
            </View>
            <T variant="small" tone="muted" numberOfLines={1}>
              {conversation.last_message?.body ?? "No messages yet"}
            </T>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

export default function MessagesTab() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return user ? <Inbox /> : <SignInPrompt what="your messages" />;
}
