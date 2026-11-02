/**
 * "Finish your profile" (D-045): new photographers, studios, content
 * creators and editors land here after signing up and stay until every
 * step is done, because until then clients can't find or book them.
 * Each step opens the screen where it is filled in; the list re-checks
 * whenever this screen comes back into view.
 */
import { Feather } from "@expo/vector-icons";
import { type Href, router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Button, Card, ErrorText, Field, Loading, Screen, T } from "@/components/ui";
import { VerifyEmailCard } from "@/components/VerifyEmailCard";
import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { space, usePalette } from "@/lib/theme";
import { markListed } from "@/lib/setup";
import { useApi } from "@/lib/useApi";

type StepKey = "email" | "name" | "bio" | "district" | "shoot_types" | "package" | "portfolio" | "audience";

interface SetupState {
  listed: boolean;
  /** Whether the influencer step applies (D-073). */
  influencer?: boolean;
  missing: { key: StepKey; label: string }[];
}

// The email step is done from the emailed link (D-053), so it has no screen.
const STEPS: { key: StepKey; text: string; href: Href }[] = [
  { key: "email", text: "Confirm your email address", href: "/studio/setup" },
  { key: "name", text: "Your name, or your studio's name", href: "/studio/profile" },
  { key: "bio", text: "A short bio (at least 50 characters)", href: "/studio/profile" },
  { key: "district", text: "The district you work from", href: "/studio/profile" },
  { key: "shoot_types", text: "At least one shoot type or content niche", href: "/studio/profile" },
  { key: "package", text: "At least one package with a price", href: "/studio/packages" },
  { key: "portfolio", text: "At least one portfolio photo or video", href: "/studio/portfolio" },
  // D-073: only shown to influencers who still need it.
  { key: "audience", text: "A public Instagram, TikTok or YouTube account with 5,000+ followers", href: "/studio/profile" },
];

/** First name for individuals who signed up without one. */
function NameForm({ onSaved }: { onSaved: () => void }) {
  const { refresh } = useAuth();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/v1/auth/me/", { method: "PATCH", body: { first_name: name.trim() } });
      await refresh();
      onSaved();
    } catch (err) {
      setError(fieldErrors(err).first_name ?? fieldErrors(err).form ?? "That didn't save.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: space.sm }}>
      <Field label="Your first name" value={name} onChangeText={setName} />
      <ErrorText message={error} />
      <Button title="Save name" onPress={save} loading={busy} disabled={!name.trim()} />
    </View>
  );
}

export default function SetupScreen() {
  const c = usePalette();
  const { user, logout } = useAuth();
  const { data, reload } = useApi<SetupState>("/api/v1/creators/me/setup/");
  if (!data) return <Loading />;
  const missing = new Set(data.missing.map((step) => step.key));
  const isStudio = user?.creator_kind === "studio";

  if (data.listed) {
    return (
      <Screen>
        <Card>
          <T variant="h2">Your profile is live</T>
          <T tone="muted">Clients can now find you in search and send booking requests.</T>
          <Button
            title="Go to PhotoSathi"
            onPress={() => {
              if (user) markListed(user.id);
              router.replace("/");
            }}
          />
        </Card>
      </Screen>
    );
  }

  // D-073: the influencer step is part of the list only for influencers.
  const steps = STEPS.filter((step) => step.key !== "audience" || data.influencer || missing.has("audience"));

  return (
    <Screen>
      <T variant="h2">Finish your profile</T>
      <T tone="muted">
        Clients can&apos;t find or book you until these are done. {steps.length - missing.size} of{" "}
        {steps.length} complete.
      </T>
      {steps.map((step) => {
        const done = !missing.has(step.key);
        // Individuals add their own name here; studios set the studio name
        // on the profile screen.
        const nameHere = step.key === "name" && !done && !isStudio;
        const emailHere = step.key === "email" && !done;
        return (
          <Card key={step.key}>
            <Pressable
              disabled={done || nameHere || emailHere}
              onPress={() => router.push(step.href)}
              accessibilityRole="button"
              accessibilityLabel={`${step.text}: ${done ? "done" : "to do"}`}
              style={{ flexDirection: "row", alignItems: "center", gap: space.md }}
            >
              <Feather
                name={done ? "check-circle" : "circle"}
                size={22}
                color={done ? c.successText : c.muted}
              />
              <T
                style={{ flex: 1, textDecorationLine: done ? "line-through" : "none" }}
                tone={done ? "muted" : "ink"}
                bold={!done}
              >
                {step.text}
              </T>
              {!done && !nameHere && !emailHere && <Feather name="chevron-right" size={18} color={c.brandText} />}
            </Pressable>
            {nameHere && <NameForm onSaved={reload} />}
            {emailHere && <VerifyEmailCard onConfirmed={reload} />}
          </Card>
        );
      })}
      <Button title="Log out" variant="ghost" icon="log-out" onPress={logout} />
    </Screen>
  );
}
