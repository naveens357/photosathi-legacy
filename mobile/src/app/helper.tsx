/**
 * PhotoSathi Helper on the phone (D-036): the same rule-based answers as
 * the website's chat box (lib/helper.ts). It is not an AI model and says
 * so. Website links in its answers are turned into app screens.
 */
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { type ComponentRef, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";

import { T } from "@/components/ui";
import { GREETING, type HelperLink, helperReply, STARTERS } from "@/lib/helper";
import { fonts, radius, space, usePalette } from "@/lib/theme";

interface Line {
  id: number;
  from: "helper" | "me";
  text: string;
  links?: HelperLink[];
}

/** Open the app screen that matches a website path from the helper. */
function openLink(href: string) {
  const [path, query = ""] = href.split("?");
  const creator = path.match(/^\/creators\/(\d+)/);
  if (creator) return router.push(`/creator/${creator[1]}`);
  if (path === "/creators") {
    // Discover reads q / category / kind / service / ordering, like the site.
    return router.push(query ? `/?${query}` : "/");
  }
  const screens: Record<string, string> = {
    "/bookings": "/bookings",
    "/messages": "/messages",
    "/insights": "/insights",
    // Projects and their group chats (D-044).
    "/projects": "/projects",
    "/login": "/sign-in",
    "/register": "/register",
    "/": "/",
  };
  router.push((screens[path] ?? "/") as never);
}

export default function HelperScreen() {
  const c = usePalette();
  const [lines, setLines] = useState<Line[]>([{ id: 0, from: "helper", ...GREETING }]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  async function ask(text: string) {
    const question = text.trim();
    if (!question) return;
    setDraft("");
    setLines((current) => [...current, { id: Date.now(), from: "me", text: question }]);
    setThinking(true);
    const reply = await helperReply(question);
    setThinking(false);
    setLines((current) => [...current, { id: Date.now() + 1, from: "helper", ...reply }]);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.page }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ padding: space.lg, gap: space.sm }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        <T variant="small" tone="muted">
          Automatic answers · not a person
        </T>
        {lines.map((line) => (
          <View key={line.id} style={{ gap: 6, alignItems: line.from === "me" ? "flex-end" : "flex-start" }}>
            <View
              style={{
                maxWidth: "85%",
                borderRadius: radius.md,
                paddingHorizontal: 12,
                paddingVertical: 8,
                backgroundColor: line.from === "me" ? c.brand : c.sunken,
              }}
            >
              <T style={{ color: line.from === "me" ? c.onBrand : c.ink }}>{line.text}</T>
            </View>
            {line.links?.map((link) => (
              <Pressable
                key={link.href + link.label}
                onPress={() => openLink(link.href)}
                accessibilityRole="link"
                style={{
                  borderWidth: 1,
                  borderColor: c.brandText,
                  borderRadius: radius.sm,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                }}
              >
                <T variant="small" bold style={{ color: c.brandText }}>
                  {link.label}
                </T>
              </Pressable>
            ))}
          </View>
        ))}
        {thinking && (
          <T variant="small" tone="muted">
            Helper is typing…
          </T>
        )}
        {lines.length <= 1 &&
          STARTERS.map((starter) => (
            <Pressable
              key={starter}
              onPress={() => ask(starter)}
              accessibilityRole="button"
              style={{
                borderWidth: 1,
                borderColor: c.line,
                borderRadius: radius.pill,
                paddingHorizontal: 14,
                paddingVertical: 8,
                alignSelf: "flex-start",
              }}
            >
              <T variant="small">{starter}</T>
            </Pressable>
          ))}
      </ScrollView>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
          padding: space.md,
          borderTopWidth: 1,
          borderTopColor: c.line,
          backgroundColor: c.surface,
        }}
      >
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Ask the PhotoSathi Helper"
          placeholderTextColor={c.muted}
          accessibilityLabel="Ask the PhotoSathi Helper"
          onSubmitEditing={() => ask(draft)}
          returnKeyType="send"
          style={{
            flex: 1,
            height: 44,
            borderRadius: radius.pill,
            backgroundColor: c.sunken,
            paddingHorizontal: 16,
            color: c.ink,
            fontFamily: fonts.regular,
            fontSize: 16,
          }}
        />
        <Pressable
          onPress={() => ask(draft)}
          disabled={!draft.trim()}
          accessibilityRole="button"
          accessibilityLabel="Send"
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: draft.trim() ? 1 : 0.4 }}
        >
          <Feather name="send" size={20} color={c.brandText} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
