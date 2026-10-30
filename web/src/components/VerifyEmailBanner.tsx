"use client";
/**
 * "Confirm your email" reminder for accounts made with a password (D-053).
 *
 * Shown under the navbar on every page until the emailed link is opened.
 * Until then the API refuses to start chats, bookings and projects, and
 * professionals aren't listed, so the banner says why and offers a new link.
 */
import { MailCheck } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/**
 * "Send a new link" button with its own result message. Used by the banner
 * and by the professional's setup checklist.
 */
export function ResendVerificationButton({ className = "" }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <span className={`inline-flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const result = await api<{ detail: string }>("/api/v1/auth/verify-email/resend/", {
              method: "POST",
            });
            setMessage(result.detail);
          } catch (error) {
            setMessage(
              error instanceof ApiError && error.status === 429
                ? "You've asked for several links already. Check your spam folder, or try again in an hour."
                : error instanceof Error
                  ? error.message
                  : "We couldn't send the email just now. Try again soon.",
            );
          } finally {
            setBusy(false);
          }
        }}
        className="font-semibold underline disabled:opacity-60"
      >
        {busy ? "Sending…" : "Send a new link"}
      </button>
      {message && <span role="status">{message}</span>}
    </span>
  );
}

// Pages where the reminder would only get in the way.
const HIDDEN_ON = ["/verify-email", "/reset-password", "/forgot-password"];

export function VerifyEmailBanner() {
  const { user } = useAuth();
  const pathname = usePathname();
  if (!user || user.email_verified || HIDDEN_ON.some((path) => pathname.startsWith(path))) {
    return null;
  }
  return (
    <div className="border-b border-warning-border bg-warning-bg text-ink">
      <p className="type-body-sm mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 sm:px-6 lg:px-8">
        <MailCheck className="h-4 w-4 shrink-0" aria-hidden />
        <span>
          <strong className="font-semibold">Confirm your email.</strong> Open the link we sent to{" "}
          {user.email} to message and book creators
          {user.role === "creator" ? " and appear in search" : ""}.
        </span>
        <ResendVerificationButton />
      </p>
    </div>
  );
}
