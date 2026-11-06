/**
 * One conversation with live delivery over a WebSocket (D-019). The app
 * passes its access token as `?token=` because it doesn't use cookies
 * (D-029); if the socket is down, sending falls back to REST. Either
 * person can block the other from the header (D-059).
 */
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, ErrorText, T } from "@/components/ui";
import { api, API_URL, freshAccessToken, reconnectDelay } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatTime } from "@/lib/format";
import { radius, space, type, usePalette } from "@/lib/theme";
import type { Conversation, Message } from "@/lib/types";

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const c = usePalette();
  const [messages, setMessages] = useState<Message[]>([]);
  const [other, setOther] = useState("Chat");
  const [blocked, setBlocked] = useState<Conversation["blocked"]>(null);
  const [draft, setDraft] = useState("");
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    api<Conversation>(`/api/v1/conversations/${id}/`).then((conv) => {
        setOther(conv.other_party.name);
        setBlocked(conv.blocked);
      }).catch(() => {});
    api<Message[]>(`/api/v1/conversations/${id}/messages/`).then(setMessages).catch(() => setError("We couldn't load the messages."));
  }, [id]);

  // Keep a socket open while the screen is shown; reconnect after drops.
  useEffect(() => {
    let stopped = false;
    let retry: ReturnType<typeof setTimeout>;
    let attempt = 0;
    async function connect() {
      const token = await freshAccessToken();
      if (stopped || !token) return;
      const ws = new WebSocket(`${API_URL.replace(/^http/, "ws")}/ws/chat/${id}/?token=${token}`);
      socket.current = ws;
      ws.onopen = () => {
        attempt = 0;
        setLive(true);
      };
      ws.onmessage = (event) => {
        const data = JSON.parse(String(event.data));
        if (data.type === "message") {
          setMessages((current) => (current.some((m) => m.id === data.message.id) ? current : [...current, data.message]));
        }
      };
      ws.onclose = () => {
        setLive(false);
        if (!stopped) retry = setTimeout(connect, reconnectDelay(attempt++));
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket.current?.close();
    };
  }, [id]);

  async function send() {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    setError(null);
    if (socket.current?.readyState === WebSocket.OPEN) {
      socket.current.send(JSON.stringify({ body }));
      return;
    }
    try {
      const saved = await api<Message>(`/api/v1/conversations/${id}/messages/`, { method: "POST", body: { body } });
      setMessages((current) => [...current, saved]);
    } catch {
      setDraft(body); // Keep what was typed.
      setError("Your message wasn't sent. Check your connection and try again.");
    }
  }

  /** Block (after a confirmation) or unblock the other person. */
  function toggleBlock() {
    const save = async (method: "POST" | "DELETE") => {
      try {
        const conv = await api<Conversation>(`/api/v1/conversations/${id}/block/`, { method });
        setBlocked(conv.blocked);
      } catch {
        setError("That didn't work. Check your connection and try again.");
      }
    };
    if (blocked === "by_me") {
      save("DELETE");
      return;
    }
    Alert.alert(`Block ${other}?`, "Neither of you will be able to send messages until you unblock them.", [
      { text: "Cancel", style: "cancel" },
      { text: "Block", style: "destructive", onPress: () => save("POST") },
    ]);
  }

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.page }}>
      <Stack.Screen
        options={{
          title: `${other}${live ? "" : " (connecting…)"}`,
          headerRight: () =>
            blocked === "by_them" ? null : (
              <Pressable onPress={toggleBlock} accessibilityRole="button" hitSlop={12}>
                <T tone="brand">{blocked === "by_me" ? "Unblock" : "Block"}</T>
              </Pressable>
            ),
        }}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
        <FlatList
          data={messages}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={{ padding: space.lg, gap: space.sm }}
          renderItem={({ item }) => {
            const mine = item.sender === user?.id;
            return (
              <View
                style={{
                  alignSelf: mine ? "flex-end" : "flex-start",
                  maxWidth: "80%",
                  backgroundColor: mine ? c.brand : c.surface,
                  borderColor: c.line,
                  borderWidth: mine ? 0 : 1,
                  borderRadius: radius.lg,
                  paddingHorizontal: space.md,
                  paddingVertical: space.sm,
                }}
              >
                <T tone={mine ? "onBrand" : "ink"}>{item.body}</T>
                <T variant="caption" tone={mine ? "onBrand" : "muted"} style={{ textAlign: "right", opacity: 0.85 }}>
                  {formatTime(item.created_at)}
                </T>
              </View>
            );
          }}
        />
        <View style={{ padding: space.md, gap: space.sm, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface }}>
          <ErrorText message={error} />
          {blocked ? (
            <T tone="muted" style={{ textAlign: "center" }}>
              {blocked === "by_me"
                ? `You blocked ${other}. Unblock them to send messages again.`
                : "You can't send messages in this conversation."}
            </T>
          ) : (
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Write a message"
              placeholderTextColor={c.muted}
              accessibilityLabel={`Message ${other}`}
              maxLength={2000}
              style={[
                type.body,
                { flex: 1, minHeight: 48, borderWidth: 1, borderColor: c.lineStrong, borderRadius: radius.sm, paddingHorizontal: space.md, color: c.ink },
              ]}
            />
            <Button title="Send" onPress={send} disabled={!draft.trim()} />
          </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
