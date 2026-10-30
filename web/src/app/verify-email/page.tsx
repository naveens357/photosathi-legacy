"use client";
/**
 * Opens the link from the "Confirm your email" message (D-053).
 *
 * `?uid=...&token=...` is sent to the API once. Works signed in or out,
 * so the link can be opened on any device.
 */
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { ResendVerificationButton } from "@/components/VerifyEmailBanner";
import { Alert, ButtonLink, Card, Loading } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

function VerifyEmail() {
  const params = useSearchParams();
  const { user, loading, refresh } = useAuth();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  // React runs effects twice in development; the link must be sent once.
  const sent = useRef(false);

  useEffect(() => {
    if (loading || sent.current) return;
    sent.current = true;
    // Always sent: the link may belong to a different account than the one
    // signed in here, and the API answers "already confirmed" itself.
    api<{ detail: string }>("/api/v1/auth/verify-email/", {
      method: "POST",
      body: { uid: params.get("uid") ?? "", token: params.get("token") ?? "" },
    })
      .then(async (data) => {
        setResult({ ok: true, text: data.detail });
        if (user) await refresh();
      })
      .catch((error) =>
        setResult({
          ok: false,
          text:
            error instanceof ApiError && error.status === 429
              ? "Too many tries. Wait a minute, then open the link again."
              : error instanceof Error
                ? error.message
                : "Something went wrong. Try the link again.",
        }),
      );
  }, [loading, user, params, refresh]);

  return (
    <div className="px-4 py-12">
      <Card className="mx-auto max-w-md space-y-5 p-6 sm:p-8">
        <h1 className="type-h2">Confirm your email</h1>
        {!result ? (
          <Loading label="Checking your link…" />
        ) : result.ok ? (
          <>
            <Alert tone="success">{result.text}</Alert>
            <ButtonLink href={user ? "/creators" : "/login"} className="w-full">
              {user ? "Find creators" : "Log in"}
            </ButtonLink>
          </>
        ) : (
          <>
            <Alert tone="danger">{result.text}</Alert>
            {user ? (
              <p className="type-body-sm">
                Need another one? <ResendVerificationButton />
              </p>
            ) : (
              <p className="type-body-sm text-muted">
                If you already confirmed your email, just log in. Otherwise log in and send yourself
                a new link from the banner at the top of the page.
              </p>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<Loading />}>
      <VerifyEmail />
    </Suspense>
  );
}
