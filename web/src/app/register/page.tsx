"use client";
/**
 * Sign-up page. The person chooses Client or Creator here (README §3, D-013).
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { Button, Card, ErrorText, Field, Input } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const ROLES = [
  {
    value: "client" as const,
    title: "I want to hire",
    text: "Find and book photographers or cinematographers.",
  },
  {
    value: "creator" as const,
    title: "I'm a creator",
    text: "Show my portfolio, set NPR prices and get bookings.",
  },
];

function RegisterForm() {
  const { register } = useAuth();
  const router = useRouter();
  const initialRole = useSearchParams().get("role") === "creator" ? "creator" : "client";
  const [role, setRole] = useState<"client" | "creator">(initialRole);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Card className="mx-auto mt-12 max-w-lg space-y-5 p-8">
      <div>
        <h1 className="text-2xl font-bold">Create your account</h1>
        <p className="text-sm text-muted">Free for clients and creators.</p>
      </div>
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await register({ email, password, first_name: firstName, last_name: lastName, role });
            router.push(role === "creator" ? "/dashboard" : "/creators");
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Could not create the account.");
            setBusy(false);
          }
        }}
      >
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium">I am joining as</legend>
          {ROLES.map((option) => (
            <label
              key={option.value}
              className={`cursor-pointer rounded-xl border-2 p-4 ${
                role === option.value ? "border-brand-500 bg-brand-50" : "border-line"
              }`}
            >
              <input
                type="radio"
                name="role"
                value={option.value}
                checked={role === option.value}
                onChange={() => setRole(option.value)}
                className="sr-only"
              />
              <span className="block font-semibold">{option.title}</span>
              <span className="text-sm text-muted">{option.text}</span>
            </label>
          ))}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="First name">
            <Input required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </Field>
          <Field label="Last name">
            <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </Field>
        </div>
        <Field label="Email">
          <Input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Password" hint="At least 8 characters, not too common.">
          <Input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <ErrorText message={error} />
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Creating account…" : "Sign up"}
        </Button>
        <p className="text-center text-xs text-muted">Google Sign-In is coming soon.</p>
      </form>
      <p className="text-center text-sm text-muted">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-brand-600 hover:underline">
          Log in
        </Link>
      </p>
    </Card>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
