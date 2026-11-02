/**
 * Root of the PhotoSathi mobile app (D-032): sign-in state, light/dark
 * navigation theme, and the stack of screens that open on top of the tabs.
 */
import { FragmentMono_400Regular } from "@expo-google-fonts/fragment-mono";
import {
  InstrumentSerif_400Regular,
  InstrumentSerif_400Regular_Italic,
} from "@expo-google-fonts/instrument-serif";
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  useFonts,
} from "@expo-google-fonts/manrope";
import { DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";

import { AuthProvider } from "@/lib/auth";
import { ShortlistsProvider } from "@/lib/shortlists";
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
      <Stack.Screen name="forgot-password" options={{ title: "Reset password", presentation: "modal" }} />
      <Stack.Screen name="creator/[id]" options={{ title: "Creator" }} />
      <Stack.Screen name="booking/[id]" options={{ title: "Booking" }} />
      <Stack.Screen name="chat/[id]" options={{ title: "Chat" }} />
      <Stack.Screen name="studio/profile" options={{ title: "Edit profile" }} />
      <Stack.Screen name="studio/packages" options={{ title: "Packages" }} />
      <Stack.Screen name="studio/portfolio" options={{ title: "Portfolio" }} />
      <Stack.Screen name="studio/team" options={{ title: "Team" }} />
      <Stack.Screen name="studio/invitations" options={{ title: "Studio invitations" }} />
      <Stack.Screen name="studio/availability" options={{ title: "Availability" }} />
      <Stack.Screen
        name="studio/setup"
        options={{ title: "Finish your profile", headerBackVisible: false, gestureEnabled: false }}
      />
      <Stack.Screen name="projects/index" options={{ title: "Projects" }} />
      <Stack.Screen name="projects/[id]" options={{ title: "Project" }} />
      <Stack.Screen name="compare" options={{ title: "Compare creators" }} />
      <Stack.Screen name="saved" options={{ title: "Saved creators" }} />
      <Stack.Screen name="helper" options={{ title: "PhotoSathi Helper" }} />
    </Stack>
  );
}

export default function RootLayout() {
  // Same typefaces as the website (D-033); wait for them so text doesn't
  // jump from the system font.
  const [fontsLoaded] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    FragmentMono_400Regular,
    InstrumentSerif_400Regular,
    InstrumentSerif_400Regular_Italic,
  });
  if (!fontsLoaded) return null;
  return (
    <AuthProvider>
      {/* Always light: white with black text (D-040). */}
      <ThemeProvider value={DefaultTheme}>
        <StatusBar style="dark" />
        <ShortlistsProvider>
          <Screens />
        </ShortlistsProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}
