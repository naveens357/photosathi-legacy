/**
 * Bottom tabs: Discover, Bookings, Messages, Insights and Account. Every
 * tab has an icon and a text label (playbook §7: no icon-only navigation).
 */
import { Feather } from "@expo/vector-icons";
import { Tabs } from "expo-router";

import type { IconName } from "@/components/ui";
import { fonts, usePalette } from "@/lib/theme";

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: "index", title: "Discover", icon: "search" },
  { name: "bookings", title: "Bookings", icon: "calendar" },
  { name: "messages", title: "Messages", icon: "message-square" },
  { name: "insights", title: "Insights", icon: "bar-chart-2" },
  { name: "account", title: "Account", icon: "user" },
];

export default function TabLayout() {
  const c = usePalette();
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
