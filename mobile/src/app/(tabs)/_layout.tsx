/**
 * Bottom tabs: Discover, Bookings, Messages, Insights and Account. Every
 * tab has an icon and a text label (playbook §7: no icon-only navigation).
 * The top bar always shows how to get into an account: "Log in" and
 * "Sign up" when signed out, the person's picture when signed in, with
 * the notification bell next to it (D-060).
 */
import { Feather } from "@expo/vector-icons";
import { Redirect, router, Tabs } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import type { IconName } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useUnreadCount } from "@/lib/notifications";
import { isMarkedListed } from "@/lib/setup";
import { useApi } from "@/lib/useApi";
import { fonts, radius, usePalette } from "@/lib/theme";

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: "index", title: "Discover", icon: "search" },
  { name: "bookings", title: "Bookings", icon: "calendar" },
  { name: "messages", title: "Messages", icon: "message-square" },
  { name: "insights", title: "Insights", icon: "bar-chart-2" },
  { name: "account", title: "Account", icon: "user" },
];

/** The bell with an unread badge; opens the Notifications screen (D-060). */
function HeaderBell() {
  const c = usePalette();
  const unread = useUnreadCount(true);
  return (
    <Pressable
      onPress={() => router.push("/notifications")}
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      hitSlop={8}
      style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
    >
      <Feather name="bell" size={22} color={c.ink} />
      {unread > 0 && (
        <View
          style={{
            position: "absolute",
            top: 4,
            right: 2,
            minWidth: 18,
            height: 18,
            paddingHorizontal: 4,
            borderRadius: 9,
            backgroundColor: c.brand,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: c.onBrand }}>
            {unread > 9 ? "9+" : unread}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** Top-right of every tab: sign-in buttons, or the bell and your picture. */
function HeaderAccount() {
  const c = usePalette();
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginRight: 16 }}>
        <HeaderBell />
        <Pressable
          onPress={() => router.push("/account")}
          accessibilityRole="button"
          accessibilityLabel="Your account"
        >
          <Avatar name={user.first_name || user.email} src={user.avatar} size={34} />
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginRight: 12 }}>
      <Pressable
        onPress={() => router.push("/sign-in")}
        accessibilityRole="button"
        style={{ paddingHorizontal: 10, height: 36, justifyContent: "center" }}
      >
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.ink }}>Log in</Text>
      </Pressable>
      <Pressable
        onPress={() => router.push("/register")}
        accessibilityRole="button"
        style={{
          paddingHorizontal: 14,
          height: 36,
          justifyContent: "center",
          borderRadius: radius.md,
          backgroundColor: c.brand,
        }}
      >
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.onBrand }}>Sign up</Text>
      </Pressable>
    </View>
  );
}

export default function TabLayout() {
  const c = usePalette();
  const { user } = useAuth();
  // Unfinished professionals go to the setup checklist first (D-045).
  const isCreator = user?.role === "creator";
  const setup = useApi<{ listed: boolean }>(isCreator ? "/api/v1/creators/me/setup/" : null);
  if (isCreator && user && setup.data && !setup.data.listed && !isMarkedListed(user.id)) {
    return <Redirect href="/studio/setup" />;
  }
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.brandText,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line },
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.ink,
        headerTitleStyle: { fontFamily: fonts.semibold },
        tabBarLabelStyle: { fontFamily: fonts.medium },
        headerRight: () => <HeaderAccount />,
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size }) => (
              <Feather name={tab.icon} size={size} color={String(color)} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
