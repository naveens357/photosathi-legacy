/**
 * Quotes and invoices on the phone (D-079): make a quick one, open its
 * PDF to share, and mark invoices paid. Longer documents are easier to
 * build on the website; both use the same API.
 */
import { Stack } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";

import { Badge, Button, Card, Chips, ErrorText, Field, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { type BusinessDocument, type Client, DOCUMENT_STATUS_LABEL } from "@/lib/business";
import { formatDate, formatNPR, todayISO } from "@/lib/format";
import { space } from "@/lib/theme";
import type { Paginated } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const KINDS = [
  { value: "invoice" as const, label: "Invoice" },
  { value: "quote" as const, label: "Quote" },
];

export default function InvoicesScreen() {
  const docs = useApi<Paginated<BusinessDocument>>("/api/v1/business/documents/");
  const clients = useApi<Paginated<Client>>("/api/v1/business/clients/");
  const [kind, setKind] = useState<"invoice" | "quote">("invoice");
  const [client, setClient] = useState("");
  const [title, setTitle] = useState("");
  const [line, setLine] = useState("");
  const [amount, setAmount] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  async function create() {
    setErrors({});
    try {
      await api("/api/v1/business/documents/", {
        method: "POST",
        body: {
          kind,
          title,
          client: client ? Number(client) : null,
          issue_date: todayISO(),
          items: [{ description: line || title, quantity: 1, unit_price_npr: Number(amount) || 0 }],
        },
      });
      setTitle("");
      setLine("");
      setAmount("");
      docs.reload();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  /** The PDF opens through a 10-minute link, in the phone's viewer. */
  async function openPdf(doc: BusinessDocument) {
    setActionError(null);
    try {
      const { url } = await api<{ url: string }>(`/api/v1/business/documents/${doc.id}/pdf-link/`, {
        method: "POST",
      });
      await Linking.openURL(url);
    } catch {
      setActionError("We couldn't open the PDF. Try again.");
    }
  }

  async function markPaid(doc: BusinessDocument) {
    setActionError(null);
    try {
      await api(`/api/v1/business/documents/${doc.id}/mark-paid/`, { method: "POST" });
      docs.reload();
    } catch (error) {
      setActionError(Object.values(fieldErrors(error))[0] ?? null);
    }
  }

  const clientOptions = [
    { value: "", label: "No client" },
    ...(clients.data?.results ?? []).slice(0, 12).map((c) => ({ value: String(c.id), label: c.name })),
  ];

  return (
    <Screen onRefresh={docs.reload} refreshing={docs.loading}>
      <Stack.Screen options={{ title: "Quotes and invoices" }} />
      <Card>
        <Chips options={KINDS} value={kind} onChange={setKind} />
        <Chips options={clientOptions} value={client} onChange={setClient} />
        <Field label="What it's for" value={title} onChangeText={setTitle} maxLength={150} error={errors.title} />
        <Field label="Line (optional)" placeholder="e.g. Full-day photography" value={line} onChangeText={setLine} maxLength={200} />
        <Field label="Amount (NPR)" value={amount} onChangeText={setAmount} keyboardType="number-pad" error={errors.items} />
        <ErrorText message={errors.form} />
        <Button title={`Create ${kind}`} icon="file-plus" onPress={create} />
      </Card>
      <SectionTitle title="All" />
      <ErrorText message={actionError ?? (docs.error && "We couldn't load your documents.")} />
      {(docs.data?.results ?? []).map((doc) => (
        <Card key={doc.id}>
          <T bold>
            {doc.number} · {doc.title}
          </T>
          <T variant="small" tone="muted">
            {[doc.client_name, formatDate(doc.issue_date), formatNPR(doc.total)].filter(Boolean).join(" · ")}
          </T>
          <Badge label={DOCUMENT_STATUS_LABEL[doc.status]} tone={doc.status === "paid" ? "success" : "neutral"} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <Button title="Open PDF" icon="file-text" variant="secondary" onPress={() => openPdf(doc)} />
            {doc.kind === "invoice" && doc.status !== "paid" && (
              <Button title="Mark paid" icon="check" variant="secondary" onPress={() => markPaid(doc)} />
            )}
          </View>
        </Card>
      ))}
      {docs.data && docs.data.results.length === 0 && <T tone="muted">No quotes or invoices yet.</T>}
    </Screen>
  );
}
