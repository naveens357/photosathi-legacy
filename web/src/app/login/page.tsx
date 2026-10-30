"use client";
/**
 * Log-in page (email + password). `?next=/path` returns the user to where
 * they were, e.g. a creator's profile.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { GoogleSignIn } from "@/components/GoogleSignIn";
import { Logo } from "@/components/Logo";
import { Button, Card, ErrorText, Field, Input, Loading } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/** Only follow site-relative `next` paths, never another website. */
function safeNext(value: string | null): string | null {
  if (!value || !value.startsWith("/")) return null;
  // SECURITY (D-051): resolve it like a browser would. "//evil.com" and
  // "/\evil.com" (a backslash counts as a slash) point to another site,
  // so anything that leaves our own origin is refused.
  const base = "https://photosathi.invalid";
  try {
    const url = new URL(value, base);
    return url.origin === base ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}

function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="px-4 py-12">
      <Card className="mx-auto max-w-md space-y-6 p-6 sm:p-8">
        <Logo variant="full" className="mx-auto h-14 w-fit" />
        <div>
          <h1 className="type-h2">Log in</h1>
          <p className="type-body mt-1 text-muted">
            Message creators, request bookings and manage your work.
          </p>
        </div>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await login(email, password);
              // Everyone lands on search (D-047); unfinished professionals
              // are then sent to their setup checklist (D-045).
              router.push(next ?? "/creators");
            } catch (err) {
              setError(
                err instanceof ApiError && err.status === 401
                  ? "That email and password don't match an account. Check both and try again."
                  : "We couldn't reach PhotoSathi. Check your connection and try again.",
              );
              setBusy(false);
            }
          }}
        >
          <Field label="Email">
            <Input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password">
            <Input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <p className="type-body-sm -mt-2 text-right">
            <Link href="/forgot-password" className="font-semibold text-brand-text hover:underline">
              Forgot your password?
            </Link>
          </p>
          <ErrorText message={error} />
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Log in
          </Button>
        </form>
        <GoogleSignIn next={next} />
        <p className="type-body-sm text-center text-muted">
          New to PhotoSathi?{" "}
          <Link href="/register" className="font-semibold text-brand-text hover:underline">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Loading />}>
      <LoginForm />
    </Suspense>
  );
}
