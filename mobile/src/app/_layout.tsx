/**
 * Root of the PhotoSathi mobile app (D-032): sign-in state, light/dark
 * navigation theme, and the stack of screens that open on top of the tabs.
 */
import { FragmentMono_400Regular } from "@expo-google-fonts/fragment-mono";
import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
  useFonts,
} from "@expo-google-fonts/geist";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";

import { AuthProvider } from "@/lib/auth";
import { fonts, usePalette } from "@/lib/theme";

function Screens() {
  const c = usePalette();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.ink,
        headerTitleStyle: { fontFamily: fonts.semibold },
        contentStyle: { backgroundColor: c.page },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ title: "Log in", presentation: "modal" }} />
      <Stack.Screen name="register" options={{ title: "Create account", presentation: "modal" }} />
      <Stack.Screen name="creator/[id]" options={{ title: "Creator" }} />
      <Stack.Screen name="booking/[id]" options={{ title: "Booking" }} />
      <Stack.Screen name="chat/[id]" options={{ title: "Chat" }} />
      <Stack.Screen name="studio/profile" options={{ title: "Edit profile" }} />
      <Stack.Screen name="studio/packages" options={{ title: "Packages" }} />
      <Stack.Screen name="studio/portfolio" options={{ title: "Portfolio" }} />
      <Stack.Screen name="studio/team" options={{ title: "Team" }} />
      <Stack.Screen name="studio/invitations" options={{ title: "Studio invitations" }} />
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();
  // Same typefaces as the website (D-033); wait for them so text doesn't
  // jump from the system font.
  const [fontsLoaded] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    FragmentMono_400Regular,
  });
  if (!fontsLoaded) return null;
  return (
    <AuthProvider>
      <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
        <StatusBar style="auto" />
        <Screens />
      </ThemeProvider>
    </AuthProvider>
  );
}
