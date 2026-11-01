"use client";
/**
 * Sign-up page. The person chooses Client or Creator here (README §3, D-013).
 */
import { Building2, Camera, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { GoogleSignIn } from "@/components/GoogleSignIn";
import { Logo } from "@/components/Logo";
import { Button, Card, ErrorText, Field, Input, Loading } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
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
    text: "Freelance photographer or cinematographer. Show my work and get bookings.",
  },
  {
    value: "studio" as const,
    icon: Building2,
    title: "We're a studio",
    text: "A photo studio with a team. Show our work, list our people, hire freelancers.",
  },
];

function RegisterForm() {
  const { register, refresh } = useAuth();
  const router = useRouter();
  const requested = useSearchParams().get("role");
  const initialRole = requested === "creator" || requested === "studio" ? requested : "client";
  const [role, setRole] = useState<"client" | "creator" | "studio">(initialRole);
  const [businessName, setBusinessName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  return (
    <div className="px-4 py-12">
      <Card className="mx-auto max-w-lg space-y-6 p-6 sm:p-8">
        <Logo variant="full" className="mx-auto h-14 w-fit" />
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
              await register({
                email,
                password,
                first_name: firstName,
                last_name: lastName,
                // A studio is a creator account with kind "studio" (D-025).
                role: role === "studio" ? "creator" : role,
              });
              if (role === "studio") {
                await api("/api/v1/creators/me/", {
                  method: "PATCH",
                  body: { kind: "studio", business_name: businessName },
                });
                await refresh();
              }
              // New clients answer a few questions first (D-065); a new
              // professional goes to search and on to the setup checklist
              // by SetupGate (D-045, D-047).
              router.push(role === "client" ? "/welcome" : "/creators");
            } catch (err) {
              setErrors(fieldErrors(err));
              setBusy(false);
            }
          }}
        >
          <fieldset>
            <legend className="type-body-sm mb-2 font-medium">I&apos;m joining as</legend>
            <div className="grid gap-3">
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
          {role === "studio" && (
            <Field
              label="Studio name"
              required
              hint="Shown to clients on your profile."
              error={errors.business_name}
            >
              <Input
                required
                maxLength={120}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
              />
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={role === "studio" ? "Owner's first name" : "First name"}
              required
              error={errors.first_name}
            >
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
        </form>
        <GoogleSignIn />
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
