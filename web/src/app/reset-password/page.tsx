"use client";
/**
 * Choose a new password from the emailed link (D-053).
 *
 * `?uid=...&token=...` come from the link. On success every device is
 * signed out, so the person logs in again with the new password.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { Alert, Button, ButtonLink, Card, ErrorText, Field, Input, Loading } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

function ResetPassword() {
  const params = useSearchParams();
  const { user, logout } = useAuth();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  if (done) {
    return (
      <>
        <Alert tone="success">{done}</Alert>
        <ButtonLink href="/login" className="w-full">
          Log in
        </ButtonLink>
      </>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setPasswordError(null);
        if (password !== repeat) {
          setPasswordError("The two passwords don't match.");
          return;
        }
        setBusy(true);
        try {
          const result = await api<{ detail: string }>("/api/v1/auth/password-reset/confirm/", {
            method: "POST",
            body: { uid: params.get("uid") ?? "", token: params.get("token") ?? "", password },
          });
          // The old sessions were revoked; clear this browser's too.
          if (user) await logout();
          setDone(result.detail);
        } catch (err) {
          const data = err instanceof ApiError ? (err.data as Record<string, unknown>) : null;
          if (data && Array.isArray(data.password)) {
            setPasswordError(data.password.join(" "));
          } else {
            setError(
              err instanceof ApiError && err.status === 429
                ? "Too many tries. Wait a minute and try again."
                : err instanceof Error
                  ? err.message
                  : "We couldn't reach PhotoSathi. Try again.",
            );
          }
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field
        label="New password"
        hint="At least 8 characters, not only numbers, and not a common password."
        error={passwordError}
      >
        <Input
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Field label="Type it again">
        <Input
          type="password"
          autoComplete="new-password"
          required
          maxLength={128}
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
      </Field>
      <ErrorText message={error} />
      {error && (
        <p className="type-body-sm">
          <Link href="/forgot-password" className="font-semibold text-brand-text hover:underline">
            Send a new link
          </Link>
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" loading={busy}>
        Save the new password
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="px-4 py-12">
      <Card className="mx-auto max-w-md space-y-6 p-6 sm:p-8">
        <h1 className="type-h2">Choose a new password</h1>
        <Suspense fallback={<Loading />}>
          <ResetPassword />
        </Suspense>
      </Card>
    </div>
  );
}
