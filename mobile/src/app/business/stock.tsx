/**
 * Stock on the phone (D-078): see what's left and update it as albums,
 * frames and drives are bought or used. Costs and history are on the
 * website.
 */
import { Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Badge, Button, Card, ErrorText, Field, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import type { StockItem } from "@/lib/business";
import { space } from "@/lib/theme";
import type { Paginated } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export default function StockScreen() {
  const items = useApi<Paginated<StockItem>>("/api/v1/business/stock/");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [moveError, setMoveError] = useState<string | null>(null);

  async function add() {
    setErrors({});
    try {
      await api("/api/v1/business/stock/", { method: "POST", body: { name, quantity: 0, low_at: 2 } });
      setName("");
      items.reload();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  /** One in (bought) or one out (used). */
  async function move(item: StockItem, reason: "purchase" | "used") {
    setMoveError(null);
    try {
      await api(`/api/v1/business/stock/${item.id}/move/`, { method: "POST", body: { reason, quantity: 1 } });
      items.reload();
    } catch (error) {
      setMoveError(fieldErrors(error).quantity ?? fieldErrors(error).form);
    }
  }

  return (
    <Screen onRefresh={items.reload} refreshing={items.loading}>
      <Stack.Screen options={{ title: "Stock" }} />
      <Card>
        <Field label="New item" placeholder="e.g. A4 photo frame" value={name} onChangeText={setName} maxLength={120} error={errors.name} />
        <ErrorText message={errors.form} />
        <Button title="Add item" icon="plus" onPress={add} />
      </Card>
      <SectionTitle title="In stock" />
      <ErrorText message={moveError} />
      {(items.data?.results ?? []).map((item) => (
        <Card key={item.id}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <T bold style={{ flex: 1 }}>
              {item.name}
            </T>
            {item.is_low && <Badge label="Low" tone="warning" />}
          </View>
          <T>
            {item.quantity} {item.unit}
          </T>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button title="Used one" icon="minus" variant="secondary" onPress={() => move(item, "used")} />
            <Button title="Bought one" icon="plus" variant="secondary" onPress={() => move(item, "purchase")} />
          </View>
        </Card>
      ))}
      {items.data && items.data.results.length === 0 && <T tone="muted">No stock items yet.</T>}
    </Screen>
  );
}
