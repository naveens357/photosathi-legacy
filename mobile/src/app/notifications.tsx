/**
 * Notifications (D-060): booking updates, payments, deliverables,
 * reviews, studio invitations and missed messages, newest first. Opened
 * from the bell in the top bar; tapping a line opens what it is about.
 */
import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SignInPrompt } from "@/components/SignInPrompt";
import { Empty, ErrorText, Loading, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { timeAgo } from "@/lib/format";
import { fetchNotifications, markAllRead, openNotification } from "@/lib/notifications";
import { space, usePalette } from "@/lib/theme";
import type { NotificationList } from "@/lib/types";

function NotificationsList() {
  const c = usePalette();
  const [data, setData] = useState<NotificationList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await fetchNotifications());
      setError(null);
    } catch {
      setError("We couldn't load your notifications. Pull down to try again.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function readAll() {
    setData((d) => d && { unread: 0, results: d.results.map((n) => ({ ...n, is_read: true })) });
    await markAllRead();
  }

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.page }}>
      <Stack.Screen
        options={{
          title: "Notifications",
          headerRight: () =>
            data && data.unread > 0 ? (
              <Pressable onPress={readAll} accessibilityRole="button" hitSlop={12}>
                <T tone="brand">Mark all read</T>
              </Pressable>
            ) : null,
        }}
      />
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        <ErrorText message={error} />
        {data === null && !error && <Loading />}
        {data?.results.length === 0 && (
          <View style={{ padding: space.lg }}>
            <Empty icon="bell" title="You're all caught up" text="Booking updates and new messages will show up here." />
          </View>
        )}
        {data?.results.map((n) => (
          <Pressable
            key={n.id}
            onPress={() => {
              setData((d) => d && { ...d, results: d.results.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)) });
              openNotification(n);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${n.text}${n.is_read ? "" : ", unread"}`}
            style={({ pressed }) => ({
              flexDirection: "row",
              gap: space.md,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
              borderBottomWidth: 1,
              borderBottomColor: c.line,
              backgroundColor: pressed ? c.sunken : n.is_read ? c.surface : c.brandSoft,
            })}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                marginTop: 7,
                backgroundColor: n.is_read ? "transparent" : c.brand,
              }}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <T bold={!n.is_read} tone={n.is_read ? "muted" : "ink"}>
                {n.text}
              </T>
              <T variant="caption" tone="muted">
                {timeAgo(n.updated_at)}
              </T>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function NotificationsScreen() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <SignInPrompt what="your notifications" />;
  return <NotificationsList />;
}
