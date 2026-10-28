"use client";
/**
 * Sign-up page. The person chooses Client or Creator here (README §3, D-013).
 */
import { Camera, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { Button, Card, ErrorText, Field, Input, Loading } from "@/components/ui";
import { fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const ROLES = [
  {
    value: "client" as const,
    icon: Search,
    title: "I want to hire",
    text: "Find and book photographers or cinematographers.",
  },
  {
    value: "creator" as const,
    icon: Camera,
    title: "I'm a creator",
    text: "Show my portfolio, set NPR prices and get booking requests.",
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
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  return (
    <div className="px-4 py-12">
      <Card className="mx-auto max-w-lg space-y-6 p-6 sm:p-8">
        <div>
          <h1 className="type-h2">Create your account</h1>
          <p className="type-body mt-1 text-muted">Free for clients and creators.</p>
        </div>
        <form
          className="space-y-5"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setErrors({});
            try {
              await register({ email, password, first_name: firstName, last_name: lastName, role });
              router.push(role === "creator" ? "/dashboard" : "/creators");
            } catch (err) {
              setErrors(fieldErrors(err));
              setBusy(false);
            }
          }}
        >
          <fieldset>
            <legend className="type-body-sm mb-2 font-medium">I&apos;m joining as</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {ROLES.map(({ value, icon: Icon, title, text }) => (
                <label
                  key={value}
                  className={`flex cursor-pointer gap-3 rounded-md border-2 p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)] ${
                    role === value
                      ? "border-brand bg-brand-soft"
                      : "border-line hover:border-line-strong"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={value}
                    checked={role === value}
                    onChange={() => setRole(value)}
                    className="sr-only"
                  />
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-text" aria-hidden />
                  <span>
                    <span className="type-body block font-semibold">{title}</span>
                    <span className="type-body-sm text-muted">{text}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" required error={errors.first_name}>
              <Input
                required
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </Field>
            <Field label="Last name" error={errors.last_name}>
              <Input
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Email" required error={errors.email}>
            <Input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field
            label="Password"
            required
            hint="At least 8 characters. Avoid common words and your name."
            error={errors.password}
          >
            <Input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <ErrorText message={errors.form ?? errors.role} />
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Create account
          </Button>
          <p className="type-body-sm text-center text-muted">
            Sign-in with Google isn&apos;t available yet.
          </p>
        </form>
        <p className="type-body-sm text-center text-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-brand-text hover:underline">
            Log in
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<Loading />}>
      <RegisterForm />
    </Suspense>
  );
}
