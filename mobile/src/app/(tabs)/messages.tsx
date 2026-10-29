/** Messages tab: the inbox of conversations (D-019). */
import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Badge, Card, Empty, ErrorText, Loading, Screen, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { space } from "@/lib/theme";
import type { Conversation } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function Inbox() {
  const { user } = useAuth();
  const { data, loading, error } = useApi<Conversation[]>("/api/v1/conversations/");
  return (
    <Screen>
      <Pressable onPress={() => router.push("/helper")} accessibilityRole="button">
        <Card>
          <T bold>PhotoSathi Helper</T>
          <T variant="small" tone="muted">
            Automatic answers: find creators or ask how things work
          </T>
        </Card>
      </Pressable>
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
