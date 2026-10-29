"use client";
/**
 * Account settings for every role: picture (D-041) and name. Email and
 * role can't be changed here (the API refuses it; see UserSerializer).
 */
import { useState } from "react";

import { AvatarEditor } from "@/components/AvatarEditor";
import { RequireUser } from "@/components/RequireUser";
import {
  Button,
  Card,
  Container,
  ErrorText,
  Field,
  Input,
  PageHeader,
  SuccessText,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { User } from "@/lib/types";

function Settings({ user }: { user: User }) {
  const { refresh } = useAuth();
  const [first, setFirst] = useState(user.first_name);
  const [last, setLast] = useState(user.last_name);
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
        body: { first_name: first.trim(), last_name: last.trim() },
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
    <Container className="max-w-3xl py-10">
      <PageHeader title="Account" description={user.email} />
      <div className="space-y-6">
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
      </div>
    </Container>
  );
}

export default function AccountPage() {
  return <RequireUser>{(user) => <Settings user={user} />}</RequireUser>;
}
