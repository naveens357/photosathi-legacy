/**
 * "Confirm your email" card for password sign-ups (D-053).
 *
 * The emailed link opens the website (it works signed out), so after
 * tapping it the person comes back and taps "I've confirmed it" to reload
 * their account. Until then the API won't start chats, bookings or
 * projects, and professionals aren't listed.
 */
import { useState } from "react";
import { View } from "react-native";

import { Alert, Button, Card, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { space } from "@/lib/theme";
import type { User } from "@/lib/types";

/** `onConfirmed` lets a parent (the setup checklist) reload once it is done. */
export function VerifyEmailCard({ onConfirmed }: { onConfirmed?: () => void } = {}) {
  const { user, refresh } = useAuth();
  const [busy, setBusy] = useState<"send" | "check" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  if (!user || user.email_verified) return null;

  async function resend() {
    setBusy("send");
    try {
      const result = await api<{ detail: string }>("/api/v1/auth/verify-email/resend/", {
        method: "POST",
      });
      setMessage({ ok: true, text: result.detail });
    } catch (error) {
      setMessage({
        ok: false,
        text:
          error instanceof ApiError && error.status === 429
            ? "You've asked for several links already. Check your spam folder, or try again in an hour."
            : "We couldn't send the email just now. Try again soon.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function check() {
    setBusy("check");
    try {
      const me = await api<User>("/api/v1/auth/me/");
      if (me.email_verified) {
        onConfirmed?.();
        await refresh(); // Hides this card everywhere.
        return;
      }
      setMessage({ ok: false, text: "Not confirmed yet. Open the link in the email first." });
    } catch {
      setMessage({ ok: false, text: "We couldn't reach PhotoSathi. Check your connection and try again." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <T variant="h3">Confirm your email</T>
      <T tone="muted">
        Open the link we sent to {user.email} to message and book creators
        {user.role === "creator" ? " and appear in search" : ""}.
      </T>
      {message && <Alert tone={message.ok ? "success" : "warning"}>{message.text}</Alert>}
      <View style={{ gap: space.sm }}>
        <Button title="I've confirmed it" onPress={check} loading={busy === "check"} />
        <Button title="Send a new link" variant="secondary" onPress={resend} loading={busy === "send"} />
      </View>
    </Card>
  );
}
