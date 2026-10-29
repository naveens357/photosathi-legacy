/** Manage packages and NPR prices (README §3 MVP item 4). */
import { useState } from "react";
import { View } from "react-native";

import { Badge, Button, Card, Chips, Empty, ErrorText, Field, Loading, Price, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { space } from "@/lib/theme";
import type { Package, Paginated, RateType } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const RATES: { value: RateType; label: string }[] = [
  { value: "package", label: "Fixed package" },
  { value: "day", label: "Per day" },
  { value: "hour", label: "Per hour" },
];

export default function Packages() {
  const { data, loading, reload } = useApi<Paginated<Package>>("/api/v1/creators/me/packages/");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [rate, setRate] = useState<RateType>("package");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function call(path: string, method: string, body?: object) {
    setErrors({});
    try {
      await api(path, { method, body });
      await reload();
      return true;
    } catch (err) {
      setErrors(fieldErrors(err));
      return false;
    }
  }

  return (
    <Screen>
      {loading && !data && <Loading />}
      {data?.results.length === 0 && (
        <Empty icon="tag" title="No packages yet" text="Add at least one so clients can see your prices." />
      )}
      {data?.results.map((pkg) => (
        <Card key={pkg.id}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.sm }}>
            <T variant="h3" style={{ flexShrink: 1 }}>
              {pkg.title}
            </T>
            {!pkg.is_active && <Badge label="Hidden" />}
          </View>
          {pkg.description ? <T tone="muted">{pkg.description}</T> : null}
          <Price amount={pkg.price_npr} rate={pkg.rate_type} />
          <Button
            title={pkg.is_active ? "Hide from clients" : "Show to clients"}
            variant="secondary"
            onPress={() => call(`/api/v1/creators/me/packages/${pkg.id}/`, "PATCH", { is_active: !pkg.is_active })}
          />
          <Button title="Delete" variant="danger" onPress={() => call(`/api/v1/creators/me/packages/${pkg.id}/`, "DELETE")} />
        </Card>
      ))}
      <Card>
        <SectionTitle title="Add a package" />
        <Field label="Title" placeholder="e.g. Full-day wedding" value={title} onChangeText={setTitle} error={errors.title} />
        <Field label="What's included" multiline value={description} onChangeText={setDescription} />
        <Field label="Price in NPR" keyboardType="number-pad" value={price} onChangeText={setPrice} error={errors.price_npr} />
        <Chips options={RATES} value={rate} onChange={setRate} />
        <ErrorText message={errors.form} />
        <Button
          title="Add package"
          icon="plus"
          disabled={!title || !price}
          onPress={async () => {
            if (
              await call("/api/v1/creators/me/packages/", "POST", {
                title,
                description,
                price_npr: Number(price),
                rate_type: rate,
              })
            ) {
              setTitle("");
              setDescription("");
              setPrice("");
            }
          }}
        />
      </Card>
    </Screen>
  );
}
