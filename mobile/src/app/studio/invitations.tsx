/** Studio invitations for an individual creator (D-025): accept, decline, leave. */
import { router } from "expo-router";

import { Badge, Button, Card, Empty, Loading, Screen, T } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate, TEAM_ROLE_LABEL } from "@/lib/format";
import type { Invitation } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export default function Invitations() {
  const { data, loading, reload } = useApi<Invitation[]>("/api/v1/creators/me/invitations/");

  async function answer(id: number, choice: "accept" | "decline") {
    await api(`/api/v1/creators/me/invitations/${id}/${choice}/`, { method: "POST" });
    reload();
  }

  return (
    <Screen>
      {loading && !data && <Loading />}
      {data?.length === 0 && (
        <Empty icon="home" title="No studio invitations" text="When a studio adds you to its team, it appears here." />
      )}
      {data?.map((item) => (
        <Card key={item.id}>
          <T bold>{item.studio_name}</T>
          <T variant="small" tone="muted">
            As {TEAM_ROLE_LABEL[item.role].toLowerCase()} · invited {formatDate(item.created_at)}
          </T>
          {item.status === "invited" && (
            <>
              <Button title="Accept" icon="check" onPress={() => answer(item.id, "accept")} />
              <Button title="Decline" variant="secondary" onPress={() => answer(item.id, "decline")} />
            </>
          )}
          {item.status === "active" && (
            <>
              <Badge label="On their team" tone="success" />
              <Button title="Leave team" variant="ghost" onPress={() => answer(item.id, "decline")} />
            </>
          )}
          {item.status === "declined" && <Badge label="Declined" />}
          <Button title="View studio" variant="ghost" onPress={() => router.push(`/creator/${item.studio_id}`)} />
        </Card>
      ))}
    </Screen>
  );
}
