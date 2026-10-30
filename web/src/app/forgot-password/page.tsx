"use client";
/**
 * "Forgot your password?" (D-053): emails a link to choose a new one.
 *
 * The reply is the same whether or not the email has an account, so the
 * page can't be used to find out who uses PhotoSathi.
 */
import Link from "next/link";
import { useState } from "react";

import { Alert, Button, Card, ErrorText, Field, Input } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="px-4 py-12">
      <Card className="mx-auto max-w-md space-y-6 p-6 sm:p-8">
        <div>
          <h1 className="type-h2">Reset your password</h1>
          <p className="type-body mt-1 text-muted">
            Enter the email you signed up with and we&apos;ll send you a link to choose a new
            password.
          </p>
        </div>
        {sent ? (
          <Alert tone="success">{sent}</Alert>
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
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
                    : err instanceof Error
                      ? err.message
                      : "We couldn't reach PhotoSathi. Try again.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Email">
              <Input
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <ErrorText message={error} />
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              Send the link
            </Button>
          </form>
        )}
        <p className="type-body-sm text-center text-muted">
          Remembered it?{" "}
          <Link href="/login" className="font-semibold text-brand-text hover:underline">
            Log in
          </Link>
        </p>
      </Card>
    </div>
  );
}
