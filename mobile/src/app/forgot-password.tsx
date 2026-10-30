/**
 * "Forgot your password?" (D-053): emails a link to choose a new password.
 *
 * The link opens the website's reset page, which works on the phone's
 * browser; then the person logs in here with the new password. The reply
 * is the same for every email, so it can't reveal who has an account.
 */
import { router } from "expo-router";
import { useState } from "react";

import { Alert, Button, ErrorText, Field, Screen, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ detail: string }>("/api/v1/auth/password-reset/", {
        method: "POST",
        body: { email },
      });
      setSent(result.detail);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? "You've asked for several links already. Check your spam folder, or try again in an hour."
          : "We couldn't reach PhotoSathi. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <T variant="h1">Reset your password</T>
      <T tone="muted">Enter the email you signed up with and we&apos;ll send you a link to choose a new password.</T>
      {sent ? (
        <>
          <Alert tone="success">{sent}</Alert>
          <Button title="Back to log in" onPress={() => router.replace("/sign-in")} />
        </>
      ) : (
        <>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            maxLength={254}
            onSubmitEditing={submit}
          />
          <ErrorText message={error} />
          <Button title="Send the link" onPress={submit} loading={busy} disabled={!email.trim()} />
        </>
      )}
    </Screen>
  );
}
