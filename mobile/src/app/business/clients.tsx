/**
 * Clients on the phone (D-079): everyone the business works for, with
 * jobs and spend, a search, and a quick way to add someone met outside
 * PhotoSathi. Tap a client for notes, tags, follow-ups and history.
 */
import { router, Stack } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Badge, Button, Card, ErrorText, Field, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import type { Client } from "@/lib/business";
import { formatNPR } from "@/lib/format";
import { space } from "@/lib/theme";
import type { Paginated } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export default function ClientsScreen() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const clients = useApi<Paginated<Client>>(
    `/api/v1/business/clients/${search ? `?q=${encodeURIComponent(search)}` : ""}`,
  );
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function add() {
    setErrors({});
    try {
      await api("/api/v1/business/clients/", { method: "POST", body: { name, phone } });
      setName("");
      setPhone("");
      clients.reload();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  return (
    <Screen onRefresh={clients.reload} refreshing={clients.loading}>
      <Stack.Screen options={{ title: "Clients" }} />
      <Field
        label="Find a client"
        placeholder="Name, phone or email"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        onSubmitEditing={() => setSearch(query.trim())}
      />
      <ErrorText message={clients.error && "We couldn't load your clients."} />
      {(clients.data?.results ?? []).map((client) => (
        <Pressable
          key={client.id}
          accessibilityRole="button"
          accessibilityLabel={client.name}
          onPress={() => router.push(`/business/client/${client.id}`)}
        >
          <Card>
            <T bold>{client.name}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
              {client.on_photosathi && <Badge label="PhotoSathi" tone="info" />}
              {client.stats.repeat && <Badge label="Repeat client" tone="success" />}
              {client.tags.map((tag) => (
                <Badge key={tag} label={tag} />
              ))}
            </View>
            <T variant="small" tone="muted">
              {client.stats.jobs} job{client.stats.jobs === 1 ? "" : "s"} · {formatNPR(client.stats.total_spend)}
            </T>
          </Card>
        </Pressable>
      ))}
      {clients.data && clients.data.results.length === 0 && <T tone="muted">No clients yet.</T>}
      <SectionTitle title="Add a client" />
      <Card>
        <Field label="Name" value={name} onChangeText={setName} maxLength={120} error={errors.name} />
        <Field label="Phone" value={phone} onChangeText={setPhone} maxLength={30} keyboardType="phone-pad" error={errors.phone} />
        <ErrorText message={errors.form} />
        <Button title="Add client" icon="user-plus" onPress={add} />
      </Card>
    </Screen>
  );
}
