/**
 * Ask for prices (D-063), the app version of the website's /quotes/new:
 * one brief to two or three creators, picked from Compare (`?creators=`)
 * and the saved list. Each creator answers with their own price on the
 * Price requests screen.
 */
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Button, Card, ErrorText, Field, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { api, ApiError, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { tomorrowISO } from "@/lib/format";
import { formatBS } from "@/lib/nepaliDate";
import { radius, space, usePalette } from "@/lib/theme";
import type { CreatorProfile } from "@/lib/types";

const MAX_CREATORS = 3;

function QuoteForm({ preset }: { preset: number[] }) {
  const c = usePalette();
  const [options, setOptions] = useState<CreatorProfile[] | null>(null);
  const [chosen, setChosen] = useState<number[]>(preset.slice(0, MAX_CREATORS));
  const [date, setDate] = useState(tomorrowISO());
  const [district, setDistrict] = useState("Kathmandu");
  const [location, setLocation] = useState("");
  const [details, setDetails] = useState("");
  const [budget, setBudget] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [creatorErrors, setCreatorErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const passed = preset.map((id) => api<CreatorProfile>(`/api/v1/creators/${id}/`).catch(() => null));
    Promise.all([Promise.all(passed), api<CreatorProfile[]>("/api/v1/favourites/").catch(() => [])]).then(
      ([fromLink, saved]) => {
        const all = [...fromLink.filter((x): x is CreatorProfile => x !== null), ...saved];
        setOptions(all.filter((x, i) => all.findIndex((y) => y.id === x.id) === i));
      },
    );
    // Only on first load: the link's creators don't change afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle(id: number) {
    setChosen((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : current.length < MAX_CREATORS ? [...current, id] : current,
    );
  }

  async function send() {
    setBusy(true);
    setErrors({});
    setCreatorErrors({});
    try {
      await api("/api/v1/quotes/", {
        method: "POST",
        body: {
          creators: chosen,
          event_date: date,
          event_district: district,
          event_location: location,
          details,
          budget_npr: Number(budget),
        },
      });
      router.replace("/quotes");
    } catch (err) {
      if (err instanceof ApiError && err.data && typeof err.data === "object" && "creators" in err.data) {
        const perCreator = (err.data as { creators: unknown }).creators;
        if (perCreator && typeof perCreator === "object" && !Array.isArray(perCreator)) {
          setCreatorErrors(perCreator as Record<string, string>);
        }
      }
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Ask for prices" }} />
      <T tone="muted">Send one brief to two or three creators. Each replies with their price; you pick one.</T>
      <Card>
        <Field label="Shoot date" hint={formatBS(date) || "YYYY-MM-DD, after today"} value={date} onChangeText={setDate} error={errors.event_date} />
        <Field label="District" hint="e.g. Kaski" value={district} onChangeText={setDistrict} error={errors.event_district} />
        <Field label="Venue or address" value={location} onChangeText={setLocation} error={errors.event_location} />
        <Field
          label="Your budget in NPR"
          hint="Sent as your offer. Creators answer with their own price."
          keyboardType="number-pad"
          value={budget}
          onChangeText={setBudget}
          error={errors.budget_npr}
        />
        <Field label="What do you need?" multiline value={details} onChangeText={setDetails} />
      </Card>
      <SectionTitle title={`Send to (${chosen.length}/${MAX_CREATORS})`} />
      {options === null && <Loading />}
      {options?.length === 0 && <T tone="muted">Save creators with the heart, or compare two, then come back here.</T>}
      {options?.map((creator) => {
        const on = chosen.includes(creator.id);
        const problem = creatorErrors[String(creator.id)];
        return (
          <View key={creator.id} style={{ gap: 4 }}>
            <Pressable
              onPress={() => toggle(creator.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: !on && chosen.length >= MAX_CREATORS }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space.md,
                padding: space.md,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: on ? c.brand : c.line,
                backgroundColor: on ? c.brandSoft : c.surface,
              }}
            >
              <Avatar name={creator.display_name} src={creator.avatar} size={36} />
              <View style={{ flex: 1 }}>
                <T bold>{creator.display_name}</T>
                <T variant="small" tone="muted">
                  {creator.city || creator.district}
                </T>
              </View>
              <T tone={on ? "brand" : "muted"}>{on ? "Chosen" : "Choose"}</T>
            </Pressable>
            {problem ? (
              <T variant="small" tone="danger">
                {problem}
              </T>
            ) : null}
          </View>
        );
      })}
      <ErrorText
        message={
          Object.keys(creatorErrors).length > 0
            ? "One of the creators can't take this request. See the note under their name."
            : (errors.creators ?? errors.form)
        }
      />
      <Button
        title={`Send to ${chosen.length} creator${chosen.length === 1 ? "" : "s"}`}
        icon="send"
        disabled={chosen.length < 2 || !location || !budget || busy}
        onPress={send}
      />
    </Screen>
  );
}

export default function NewQuoteScreen() {
  const { creators = "" } = useLocalSearchParams<{ creators?: string }>();
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <SignInPrompt what="price requests" />;
  const preset = creators
    .split(",")
    .map(Number)
    .filter((id) => id > 0);
  return <QuoteForm preset={preset} />;
}
