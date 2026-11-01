/**
 * First-run welcome for new clients (D-065), the app version of the
 * website's /welcome: shoot type, district, budget and an optional date,
 * then Discover opens already filtered. Every question can be skipped.
 */
import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView } from "react-native";

import { Button, Card, Chips, Field, Screen, T } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatBS } from "@/lib/nepaliDate";
import type { Category } from "@/lib/types";

const BUDGETS = [
  { value: "", label: "Not sure" },
  { value: "25000", label: "Up to 25k" },
  { value: "50000", label: "Up to 50k" },
  { value: "100000", label: "Up to 1 lakh" },
  { value: "200000", label: "Up to 2 lakh" },
];

export default function WelcomeScreen() {
  const { user } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState("");
  const [district, setDistrict] = useState("");
  const [budget, setBudget] = useState("");
  const [date, setDate] = useState("");

  useEffect(() => {
    api<Category[]>("/api/v1/categories/").then(setCategories).catch(() => {});
  }, []);

  function show() {
    const params = Object.fromEntries(
      Object.entries({
        category,
        district: district.trim(),
        max_price: budget,
        available_on: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
      }).filter(([, value]) => value),
    );
    router.replace({ pathname: "/", params });
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Welcome" }} />
      <T variant="h1">What are you planning{user?.first_name ? `, ${user.first_name}` : ""}?</T>
      <T tone="muted">Answer what you know and we&apos;ll show creators who fit. You can change everything later.</T>
      <Card>
        <T bold>Type of shoot</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Chips
            options={[{ value: "", label: "Any" }, ...categories.map((x) => ({ value: x.slug, label: x.name }))]}
            value={category}
            onChange={setCategory}
          />
        </ScrollView>
        <Field label="Where?" placeholder="District, e.g. Kaski" value={district} onChangeText={setDistrict} />
        <T bold>Budget</T>
        <Chips options={BUDGETS} value={budget} onChange={setBudget} />
        <Field
          label="Date, if you know it"
          placeholder="YYYY-MM-DD"
          hint={formatBS(date) || "Shows only creators free that day."}
          value={date}
          onChangeText={setDate}
        />
      </Card>
      <Button title="Show me creators" icon="arrow-right" onPress={show} />
      <Button title="Skip, show everyone" variant="ghost" onPress={() => router.replace("/")} />
    </Screen>
  );
}
