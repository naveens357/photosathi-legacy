/**
 * Change password (D-071), the app version of the website's form: the
 * current password (unless the account was made with Google and has
 * none), then the new one twice. Other devices are signed out; the app
 * keeps the fresh tokens the API returns, so it stays signed in.
 */
import { router, Stack } from "expo-router";
import { useState } from "react";

import { Button, ErrorText, Field, Loading, Screen, T } from "@/components/ui";
import { api, fieldErrors, tokens } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function PasswordScreen() {
  const { user, loading, refresh } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  if (loading || !user) return <Loading />;

  async function save() {
    setErrors({});
    if (next !== again) {
      setErrors({ again: "The two new passwords don't match." });
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ access: string; refresh: string }>("/api/v1/auth/password/", {
        method: "POST",
        body: { current_password: current, password: next },
      });
      // The old refresh token was revoked with the other sessions.
      await tokens.save(result.access, result.refresh);
      await refresh();
      router.back();
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: user.has_password ? "Change password" : "Set a password" }} />
      <T tone="muted">
        {user.has_password
          ? "You'll stay signed in here; other phones and browsers are signed out."
          : "You signed up with Google. Add a password to also log in with your email."}
      </T>
      {user.has_password && (
        <Field
          label="Current password"
          secureTextEntry
          autoComplete="current-password"
          value={current}
          onChangeText={setCurrent}
          error={errors.current_password}
        />
      )}
      <Field
        label="New password"
        hint="At least 8 characters. Avoid common words and your name."
        secureTextEntry
        autoComplete="new-password"
        value={next}
        onChangeText={setNext}
        error={errors.password}
      />
      <Field label="New password again" secureTextEntry value={again} onChangeText={setAgain} error={errors.again} />
      <ErrorText message={errors.form} />
      <Button
        title={user.has_password ? "Change password" : "Set password"}
        disabled={busy || next.length < 8 || (user.has_password && !current)}
        onPress={save}
      />
    </Screen>
  );
}
