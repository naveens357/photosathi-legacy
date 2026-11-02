"use client";
/**
 * "Sign in with Google" (D-030), using Google's own button script so the
 * person types their Google password only on Google's page.
 *
 * Google gives us a signed ID token (`credential`), which the API checks.
 * A first-time person picks client, creator or studio before their
 * account is created. Hidden when NEXT_PUBLIC_GOOGLE_CLIENT_ID isn't set.
 */
import { Building2, Camera, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAuth, type GoogleSignUp } from "@/lib/auth";
import { fieldErrors } from "@/lib/api";

import { Dialog } from "./Dialog";
import { Button, ErrorText, Field, Input } from "./ui";

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

/** Minimal typing for the parts of Google Identity Services we use. */
interface GoogleIdentity {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (r: { credential: string }) => void;
      }) => void;
      renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

const ROLES = [
  { value: "client" as const, icon: Search, title: "I want to hire" },
  { value: "creator" as const, icon: Camera, title: "I'm a creator" },
  { value: "studio" as const, icon: Building2, title: "We're a studio" },
];

/**
 * @param next where to go after signing in.
 * @param divider the "or" line above the button, for pages where it sits
 *   under an email form; the sign-up popup (D-069) puts it first, so it
 *   turns the line off.
 */
export function GoogleSignIn({
  next,
  divider = true,
}: {
  next?: string | null;
  divider?: boolean;
}) {
  const { googleSignIn } = useAuth();
  const router = useRouter();
  const holder = useRef<HTMLDivElement>(null);
  const [credential, setCredential] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [role, setRole] = useState<GoogleSignUp["role"]>("client");
  const [businessName, setBusinessName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function finish(token: string, signUp?: GoogleSignUp) {
    setBusy(true);
    setError(null);
    try {
      const result = await googleSignIn(token, signUp);
      if (result === "role_required") {
        setCredential(token);
        setChoosing(true);
        return;
      }
      setChoosing(false);
      // Land on search (D-047); SetupGate sends unfinished professionals
      // to their checklist (D-045).
      router.push(next ?? "/creators");
    } catch (err) {
      setError(fieldErrors(err).form ?? fieldErrors(err).business_name ?? "Google sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  // Load Google's script once and draw its button.
  useEffect(() => {
    if (!CLIENT_ID) return;
    const draw = () => {
      if (!window.google || !holder.current) return;
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: (response) => finish(response.credential),
      });
      window.google.accounts.id.renderButton(holder.current, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        width: 320,
        // Match the page language rather than the browser's.
        locale: "en",
      });
    };
    if (window.google) return draw();
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = draw;
    document.head.appendChild(script);
    // finish() is stable enough for this one-time setup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!CLIENT_ID) return null;

  return (
    <div className="space-y-3">
      {divider && (
        <div className="type-body-sm flex items-center gap-3 text-muted">
          <span className="h-px flex-1 bg-line" />
          or
          <span className="h-px flex-1 bg-line" />
        </div>
      )}
      <div ref={holder} className="flex justify-center" />
      {!choosing && <ErrorText message={error} />}

      <Dialog open={choosing} onClose={() => setChoosing(false)} title="One more step">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (credential) finish(credential, { role, business_name: businessName });
          }}
        >
          <fieldset>
            <legend className="type-body mb-2">How will you use PhotoSathi?</legend>
            <div className="grid gap-2">
              {ROLES.map(({ value, icon: Icon, title }) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-center gap-3 rounded-sm border-2 p-3 ${
                    role === value ? "border-brand bg-brand-soft" : "border-line"
                  }`}
                >
                  <input
                    type="radio"
                    name="google-role"
                    className="sr-only"
                    checked={role === value}
                    onChange={() => setRole(value)}
                  />
                  <Icon className="h-5 w-5 text-brand-text" aria-hidden />
                  <span className="type-body font-semibold">{title}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {role === "studio" && (
            <Field label="Studio name" required>
              <Input
                required
                maxLength={120}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
              />
            </Field>
          )}
          <ErrorText message={error} />
          <Button type="submit" className="w-full" loading={busy}>
            Create my account
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
