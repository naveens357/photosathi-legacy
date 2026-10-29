/**
 * Shown on tabs that need an account when nobody is signed in. Browsing
 * creators works without an account; booking, chat and insights don't.
 */
import { router } from "expo-router";
import { View } from "react-native";

import { Button, Empty, Screen } from "./ui";

export function SignInPrompt({ what }: { what: string }) {
  return (
    <Screen>
      <Empty
        icon="lock"
        title={`Log in to see ${what}`}
        text="Browsing creators is free. You need an account to book, chat and track your work."
        action={
          <View style={{ gap: 8, alignSelf: "stretch" }}>
            <Button title="Log in" onPress={() => router.push("/sign-in")} />
            <Button title="Create an account" variant="secondary" onPress={() => router.push("/register")} />
          </View>
        }
      />
    </Screen>
  );
}
