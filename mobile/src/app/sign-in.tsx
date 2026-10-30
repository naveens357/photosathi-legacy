/** Log in with email and password (Bearer tokens, D-029/D-032). */
import { router } from "expo-router";
import { useState } from "react";

import { BrandLogo } from "@/components/BrandLogo";
import { Button, ErrorText, Field, Screen, T } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function SignIn() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      // Back to where they came from; opened directly (e.g. a link), go home.
      if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? "That email and password don't match an account."
          : "We couldn't reach PhotoSathi. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <BrandLogo />
      <T variant="h1">Welcome back</T>
      <T tone="muted">Message creators, request bookings and manage your work.</T>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={submit}
      />
      <Button title="Forgot your password?" variant="ghost" onPress={() => router.push("/forgot-password")} />
      <ErrorText message={error} />
      <Button title="Log in" onPress={submit} loading={busy} disabled={!email || !password} />
      <Button title="New here? Create an account" variant="ghost" onPress={() => router.replace("/register")} />
    </Screen>
  );
}
