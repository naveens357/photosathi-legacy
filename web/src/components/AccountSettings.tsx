"use client";
/**
 * Account settings for every role: picture (D-041), name, a client's
 * business (D-070) and the password (D-071). Email and role can't be
 * changed here (the API refuses it; see UserSerializer).
 *
 * Shared by /account (clients) and the Account tab of My studio
 * (creators and studios), so a creator has one page for everything.
 */
import { useState, useEffect } from "react";

import { AvatarEditor } from "@/components/AvatarEditor";
import { Button, Card, ErrorText, Field, Input, SuccessText, Select } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Choices, User } from "@/lib/types";

export function AccountSettings({ user }: { user: User }) {
  const { refresh } = useAuth();
  const [first, setFirst] = useState(user.first_name);
  const [last, setLast] = useState(user.last_name);
  // D-070: clients hiring for a business.
  const [businessName, setBusinessName] = useState(user.business_name ?? "");
  const [businessType, setBusinessType] = useState(user.business_type ?? "");
  const [choices, setChoices] = useState<Choices | null>(null);
  useEffect(() => {
    if (user.role === "client")
      api<Choices>("/api/v1/choices/")
        .then(setChoices)
        .catch(() => {});
  }, [user.role]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    setSaved(false);
    try {
      await api("/api/v1/auth/me/", {
        method: "PATCH",
        body: {
          first_name: first.trim(),
          last_name: last.trim(),
          ...(user.role === "client"
            ? { business_name: businessName.trim(), business_type: businessType }
            : {}),
        },
      });
      await refresh();
      setSaved(true);
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Card>
        <AvatarEditor />
      </Card>
      <Card>
        <form onSubmit={save} className="space-y-4">
          <h2 className="type-h3">Your name</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" error={errors.first_name}>
              <Input value={first} onChange={(e) => setFirst(e.target.value)} maxLength={150} />
            </Field>
            <Field label="Last name" error={errors.last_name}>
              <Input value={last} onChange={(e) => setLast(e.target.value)} maxLength={150} />
            </Field>
          </div>
          {user.role === "client" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Business name"
                hint="Optional. If you hire for a business, creators see this name."
                error={errors.business_name}
              >
                <Input
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  maxLength={120}
                />
              </Field>
              <Field label="Type of business" error={errors.business_type}>
                <Select value={businessType} onChange={(e) => setBusinessType(e.target.value)}>
                  <option value="">Not a business</option>
                  {choices?.business_types.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
          {user.creator_kind === "studio" && (
            <p className="type-body-sm text-muted">
              Clients see your studio name, which you change in My studio.
            </p>
          )}
          <ErrorText message={errors.form} />
          <SuccessText message={saved ? "Saved." : null} />
          <Button type="submit" loading={busy}>
            Save name
          </Button>
        </form>
      </Card>
      <ChangePassword user={user} />
    </div>
  );
}

/**
 * Change password (D-071). Asks for the current password unless the
 * account was made with Google and has none yet; other devices are
 * signed out, this one stays signed in.
 */
function ChangePassword({ user }: { user: User }) {
  const { refresh } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setSaved(false);
    if (next !== again) {
      setErrors({ again: "The two new passwords don't match." });
      return;
    }
    setBusy(true);
    try {
      await api("/api/v1/auth/password/", {
        method: "POST",
        body: { current_password: current, password: next },
      });
      await refresh();
      setCurrent("");
      setNext("");
      setAgain("");
      setSaved(true);
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={save} className="space-y-4">
        <div>
          <h2 className="type-h3">{user.has_password ? "Change password" : "Set a password"}</h2>
          <p className="type-body-sm mt-1 text-muted">
            {user.has_password
              ? "You'll stay signed in here; other phones and browsers are signed out."
              : "You signed up with Google. Add a password to also log in with your email."}
          </p>
        </div>
        {user.has_password && (
          <Field label="Current password" required error={errors.current_password}>
            <Input
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="New password"
            required
            hint="At least 8 characters. Avoid common words and your name."
            error={errors.password}
          >
            <Input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </Field>
          <Field label="New password again" required error={errors.again}>
            <Input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={again}
              onChange={(e) => setAgain(e.target.value)}
            />
          </Field>
        </div>
        <ErrorText message={errors.form} />
        <SuccessText message={saved ? "Your password is changed." : null} />
        <Button type="submit" loading={busy}>
          {user.has_password ? "Change password" : "Set password"}
        </Button>
      </form>
    </Card>
  );
}
