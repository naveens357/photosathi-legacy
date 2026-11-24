/**
 * Assistant features in the app (D-077), matching the website:
 *
 * - ForYou: "Picked for you" on Discover, from saved and booked creators;
 * - SimilarCreators: creators like this one, under a profile;
 * - TeamSuggestions: on a project, the roles its brief needs and free
 *   creators who fit each one.
 *
 * Every suggestion shows why it was made. Hiring stays a normal booking
 * request the person sends themselves (D-044).
 */
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { api } from "@/lib/api";
import type { SuggestedCreator, TeamPlan } from "@/lib/assistant";
import { useAuth } from "@/lib/auth";
import { space, usePalette } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

import { Avatar } from "./Avatar";
import { CreatorCard } from "./CreatorCard";
import { Button, Card, ErrorText, Price, SectionTitle, T } from "./ui";

/** A sideways row of suggested creator cards. */
function Row({ creators }: { creators: SuggestedCreator[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md }}>
      {creators.map((creator) => (
        <View key={creator.id} style={{ width: 260 }}>
          <CreatorCard creator={creator} reasons={creator.reasons} />
        </View>
      ))}
    </ScrollView>
  );
}

/** "Picked for you" for signed-in people; nothing otherwise. */
export function ForYou() {
  const { user } = useAuth();
  const data = useApi<{ basis: "history" | "popular"; results: SuggestedCreator[] }>(
    user ? "/api/v1/ai/for-you/" : null,
  );
  if (!user || !data.data || data.data.results.length === 0) return null;
  return (
    <View style={{ gap: space.sm }}>
      <SectionTitle title={data.data.basis === "history" ? "Picked for you" : "Top rated to start with"} />
      <T variant="small" tone="muted">
        {data.data.basis === "history"
          ? "Based on the creators you saved and booked."
          : "Save or book creators and we'll suggest others like them."}
      </T>
      <Row creators={data.data.results} />
    </View>
  );
}

/** Creators like this one, under a profile. */
export function SimilarCreators({ creatorId }: { creatorId: number }) {
  const similar = useApi<SuggestedCreator[]>(`/api/v1/creators/${creatorId}/similar/`);
  if (!similar.data || similar.data.length === 0) return null;
  return (
    <View style={{ gap: space.sm }}>
      <SectionTitle title="Similar creators" />
      <T variant="small" tone="muted">
        Matched on shoot types, place, price and services.
      </T>
      <Row creators={similar.data} />
    </View>
  );
}

/** "Suggest a team" on a project the person owns. */
export function TeamSuggestions({ projectId }: { projectId: number }) {
  const c = usePalette();
  const [plan, setPlan] = useState<TeamPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function suggest() {
    setBusy(true);
    setError(null);
    try {
      setPlan(
        await api<TeamPlan>("/api/v1/ai/team/", {
          method: "POST",
          body: { project: projectId },
        }),
      );
    } catch {
      setError("We couldn't suggest a team just now. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space.sm }}>
      <SectionTitle title="Suggest a team" />
      <T variant="small" tone="muted">
        PhotoSathi reads your brief, works out who the job needs, and picks creators who are free and fit your place
        and budget. You choose who to send a request to.
      </T>
      <Button
        title={plan ? "Suggest again" : "Suggest a team"}
        icon="zap"
        variant={plan ? "secondary" : "primary"}
        loading={busy}
        onPress={suggest}
      />
      <ErrorText message={error} />
      {/* D-081: a brief with no shoot in it gets no guessed roles. */}
      {plan && plan.roles.length === 0 && (
        <T variant="small" tone="muted">
          We couldn&apos;t tell from the brief who you need. Edit it to say what you want made, for example photos, a
          video, reels or drone shots, then try again.
        </T>
      )}
      {plan?.roles.map((role) => (
        <Card key={role.role}>
          <T variant="h3">{role.label}</T>
          <T variant="small" tone="muted">
            {role.why}
          </T>
          {role.creators.length === 0 ? (
            <Button
              title={`Search all ${role.label.toLowerCase()}s`}
              variant="ghost"
              onPress={() => router.push(`/?service=${role.service}&project=${projectId}`)}
            />
          ) : (
            role.creators.map((creator) => (
              <Pressable
                key={creator.id}
                accessibilityRole="button"
                accessibilityLabel={`${creator.display_name}, ${role.label}`}
                onPress={() => router.push(`/creator/${creator.id}?project=${projectId}`)}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.sm,
                  paddingVertical: space.sm,
                  borderTopWidth: 1,
                  borderTopColor: c.line,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Avatar name={creator.display_name} src={creator.avatar} size={40} />
                <View style={{ flex: 1 }}>
                  <T bold>{creator.display_name}</T>
                  <T variant="small" tone="muted">
                    {[creator.district || "Nepal", ...creator.reasons].join(" · ")}
                  </T>
                </View>
                <Price amount={creator.starting_price_npr} prefix="From" />
              </Pressable>
            ))
          )}
        </Card>
      ))}
    </View>
  );
}
