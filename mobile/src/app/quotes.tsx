/**
 * Price requests (D-063): each brief sent to several creators, with every
 * creator's status and price. "Accept this price" confirms that booking
 * and cancels the other open answers.
 */
import { router, Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { SignInPrompt } from "@/components/SignInPrompt";
import { StatusBadge } from "@/components/StatusBadge";
import { Button, Card, Empty, ErrorText, Loading, Price, Screen, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatNPR } from "@/lib/format";
import { formatDateBoth } from "@/lib/nepaliDate";
import { space } from "@/lib/theme";
import type { Quote, QuoteAnswer } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function QuoteList() {
  const { data, loading, error, reload } = useApi<Quote[]>("/api/v1/quotes/");
  const [actionError, setActionError] = useState<string | null>(null);

  async function accept(answer: QuoteAnswer) {
    setActionError(null);
    try {
      await api(`/api/v1/bookings/${answer.booking}/accept_counter/`, { method: "POST" });
      reload();
    } catch (err) {
      setActionError(fieldErrors(err).status ?? fieldErrors(err).form ?? "That didn't work. Try again.");
    }
  }

  return (
    <Screen onRefresh={reload} refreshing={loading && !!data}>
      <Stack.Screen options={{ title: "Price requests" }} />
      <Button title="Ask for prices" icon="plus" onPress={() => router.push("/ask-prices")} />
      <ErrorText message={error ?? actionError} />
      {loading && !data && <Loading />}
      {data?.length === 0 && (
        <Empty icon="dollar-sign" title="No price requests yet" text="Compare two creators or save a few, then ask them all at once." />
      )}
      {data?.map((quote) => {
        const decided = quote.answers.some((a) => ["confirmed", "delivered", "completed"].includes(a.status));
        return (
          <Card key={quote.id}>
            <T variant="h3">{formatDateBoth(quote.event_date)}</T>
            <T tone="muted">
              {quote.event_location}, {quote.event_district} · budget {formatNPR(quote.budget_npr)}
            </T>
            {quote.answers.map((answer) => (
              <View key={answer.booking} style={{ gap: space.sm, paddingTop: space.sm }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                  <Avatar name={answer.creator_name} src={answer.avatar} size={32} />
                  <T bold style={{ flex: 1 }}>
                    {answer.creator_name}
                  </T>
                  <StatusBadge status={answer.status} />
                </View>
                {answer.status === "countered" && answer.price_npr !== null ? (
                  <View>
                    <Price amount={answer.price_npr} />
                    {answer.note ? <T variant="small" tone="muted">{answer.note}</T> : null}
                  </View>
                ) : answer.status === "requested" ? (
                  <T variant="small" tone="muted">
                    Waiting for their price.
                  </T>
                ) : null}
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  {answer.status === "countered" && !decided && (
                    <Button title="Accept this price" onPress={() => accept(answer)} />
                  )}
                  <Button title="Open" variant="secondary" onPress={() => router.push(`/booking/${answer.booking}`)} />
                </View>
              </View>
            ))}
          </Card>
        );
      })}
    </Screen>
  );
}

export default function QuotesScreen() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <SignInPrompt what="your price requests" />;
  return <QuoteList />;
}
