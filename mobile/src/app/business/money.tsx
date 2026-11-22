/**
 * Money on the phone (D-078): record money in or out the moment it
 * happens, and see the latest lines. Payments recorded on PhotoSathi
 * bookings appear by themselves.
 */
import { Stack } from "expo-router";
import { useState } from "react";

import { Badge, Button, Card, Chips, ErrorText, Field, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { CATEGORY_LABEL, EXPENSE_CATEGORIES, INCOME_CATEGORIES, type MoneyLine } from "@/lib/business";
import { formatDate, formatNPR, todayISO } from "@/lib/format";
import { useApi } from "@/lib/useApi";

const KINDS = [
  { value: "income" as const, label: "Money in" },
  { value: "expense" as const, label: "Money out" },
];

export default function MoneyScreen() {
  const ledger = useApi<MoneyLine[]>("/api/v1/business/ledger/");
  const [kind, setKind] = useState<"income" | "expense">("income");
  const [category, setCategory] = useState("job_payment");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  function changeKind(next: "income" | "expense") {
    setKind(next);
    setCategory(next === "income" ? "job_payment" : "travel");
  }

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      await api("/api/v1/business/money/", {
        method: "POST",
        body: { kind, category, amount_npr: Number(amount), date, note },
      });
      setAmount("");
      setNote("");
      ledger.reload();
    } catch (error) {
      setErrors(fieldErrors(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen onRefresh={ledger.reload} refreshing={ledger.loading}>
      <Stack.Screen options={{ title: "Money" }} />
      <Card>
        <Chips options={KINDS} value={kind} onChange={changeKind} />
        <Chips
          options={kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES}
          value={category}
          onChange={setCategory}
        />
        <Field label="Amount (NPR)" value={amount} onChangeText={setAmount} keyboardType="number-pad" error={errors.amount_npr} />
        <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" error={errors.date} />
        <Field label="Note" value={note} onChangeText={setNote} maxLength={200} />
        <ErrorText message={errors.form ?? errors.category} />
        <Button title="Record" icon="check" loading={busy} onPress={save} />
      </Card>
      <SectionTitle title="Latest" />
      <ErrorText message={ledger.error && "We couldn't load your books."} />
      {(ledger.data ?? []).slice(0, 50).map((line, index) => (
        <Card key={line.id ?? `app-${index}`}>
          <T bold>
            {line.kind === "income" ? "+ " : "− "}
            {formatNPR(line.amount)}
          </T>
          <T variant="small">{line.label}</T>
          <T variant="small" tone="muted">
            {formatDate(line.date)} · {CATEGORY_LABEL[line.category] ?? line.category}
          </T>
          {line.source === "app" && <Badge label="PhotoSathi booking" tone="info" />}
        </Card>
      ))}
    </Screen>
  );
}
