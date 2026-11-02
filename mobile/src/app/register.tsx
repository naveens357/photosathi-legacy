/**
 * Sign up as a client, an individual creator, a studio (D-013, D-025), an
 * influencer or a business (D-070).
 */
import { router } from "expo-router";
import { useState } from "react";

import { BrandLogo } from "@/components/BrandLogo";
import { Button, Chips, ErrorText, Field, Screen, T } from "@/components/ui";
import { fieldErrors } from "@/lib/api";
import { type SignUpRole, useAuth } from "@/lib/auth";
import type { Choices } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const ROLES: { value: SignUpRole; label: string }[] = [
  { value: "client", label: "I want to hire" },
  { value: "creator", label: "I'm a creator" },
  { value: "studio", label: "We're a studio" },
  { value: "influencer", label: "I'm an influencer" },
  { value: "business", label: "We're a business" },
];

export default function Register() {
  const { register } = useAuth();
  const [role, setRole] = useState<SignUpRole>("client");
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState("");
  const choices = useApi<Choices>("/api/v1/choices/");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setErrors({});
    try {
      await register({
        email,
        password,
        first_name: firstName,
        last_name: lastName,
        role,
        business_name: businessName,
        business_type: businessType,
      });
      // New clients answer a few questions first (D-065); others go back
      // to where they came from, or home when opened directly.
      if (role === "client" || role === "business") router.replace("/welcome");
      else if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <BrandLogo />
      <T variant="h1">Create your account</T>
      <T variant="small" bold>
        I&apos;m joining as
      </T>
      <Chips options={ROLES} value={role} onChange={setRole} />
      {role === "business" && (
        <>
          <Field label="Business name" value={businessName} onChangeText={setBusinessName} error={errors.business_name} />
          <T variant="small" bold>
            Type of business
          </T>
          <Chips options={choices.data?.business_types ?? []} value={businessType} onChange={setBusinessType} />
        </>
      )}
      {role === "studio" && (
        <Field
          label="Studio name"
          hint="Shown to clients on your profile."
          value={businessName}
          onChangeText={setBusinessName}
          error={errors.business_name}
        />
      )}
      <Field
        label={role === "studio" ? "Owner's first name" : "First name"}
        value={firstName}
        onChangeText={setFirstName}
        autoComplete="given-name"
        error={errors.first_name}
      />
      <Field label="Last name" value={lastName} onChangeText={setLastName} autoComplete="family-name" />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        error={errors.email}
      />
      <Field
        label="Password"
        hint="At least 8 characters. Avoid common words and your name."
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        error={errors.password}
      />
      <ErrorText message={errors.form ?? errors.role} />
      <Button
        title="Create account"
        onPress={submit}
        loading={busy}
        disabled={
          !email ||
          !password ||
          !firstName ||
          ((role === "studio" || role === "business") && !businessName) ||
          (role === "business" && !businessType)
        }
      />
      <Button title="Already registered? Log in" variant="ghost" onPress={() => router.replace("/sign-in")} />
    </Screen>
  );
}
