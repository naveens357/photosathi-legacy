/**
 * Studio team (D-025): invite creators on PhotoSathi (they must accept) or
 * list people who aren't on PhotoSathi with a link to their work.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Badge, Button, Card, Chips, Empty, ErrorText, Field, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { TEAM_ROLE_LABEL } from "@/lib/format";
import { space } from "@/lib/theme";
import type { CreatorProfile, Paginated, TeamMember, TeamRole } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const ROLES = Object.entries(TEAM_ROLE_LABEL).map(([value, label]) => ({ value: value as TeamRole, label }));
const STATUS = {
  invited: { label: "Invite sent", tone: "warning" },
  active: { label: "On your profile", tone: "success" },
  declined: { label: "Declined", tone: "danger" },
  listed: { label: "Not on PhotoSathi", tone: "neutral" },
} as const;

export default function Team() {
  const { data, loading, reload } = useApi<TeamMember[]>("/api/v1/creators/me/team/");
  const [mode, setMode] = useState<"invite" | "external">("invite");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CreatorProfile[]>([]);
  const [picked, setPicked] = useState<CreatorProfile | null>(null);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [role, setRole] = useState<TeamRole>("photographer");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function search() {
    const page = await api<Paginated<CreatorProfile>>(`/api/v1/creators/?kind=individual&q=${encodeURIComponent(query)}`);
    setResults(page.results);
  }

  async function add() {
    setErrors({});
    try {
      await api("/api/v1/creators/me/team/", {
        method: "POST",
        body: mode === "invite" ? { creator: picked?.id, role } : { name, link, role },
      });
      setPicked(null);
      setResults([]);
      setName("");
      setLink("");
      reload();
    } catch (err) {
      setErrors(fieldErrors(err));
    }
  }

  return (
    <Screen>
      <T tone="muted">Creators you invite appear on your profile only after they accept.</T>
      {loading && !data && <Loading />}
      {data?.length === 0 && <Empty icon="users" title="No team members yet" text="Show clients who will shoot their event." />}
      {data?.map((member) => (
        <Card key={member.id}>
          <T bold>{member.display_name}</T>
          <T variant="small" tone="muted">
            {TEAM_ROLE_LABEL[member.role]}
          </T>
          <Badge label={STATUS[member.status].label} tone={STATUS[member.status].tone} />
          <Button
            title="Remove"
            variant="ghost"
            onPress={async () => {
              await api(`/api/v1/creators/me/team/${member.id}/`, { method: "DELETE" });
              reload();
            }}
          />
        </Card>
      ))}
      <Card>
        <SectionTitle title="Add a team member" />
        <Chips
          options={[
            { value: "invite", label: "On PhotoSathi" },
            { value: "external", label: "Not on PhotoSathi" },
          ]}
          value={mode}
          onChange={(value) => setMode(value as "invite" | "external")}
        />
        {mode === "invite" && !picked && (
          <>
            <Field label="Find a creator" value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" />
            <Button title="Search" variant="secondary" icon="search" onPress={search} />
            {results.map((creator) => (
              <Pressable key={creator.id} onPress={() => setPicked(creator)} style={{ paddingVertical: space.sm }}>
                <T bold>{creator.display_name}</T>
                <T variant="small" tone="muted">
                  {[creator.city, creator.district].filter(Boolean).join(", ")}
                </T>
              </Pressable>
            ))}
          </>
        )}
        {mode === "invite" && picked && (
          <View style={{ gap: space.sm }}>
            <T>
              Inviting <T bold>{picked.display_name}</T>
            </T>
            <Button title="Choose someone else" variant="ghost" onPress={() => setPicked(null)} />
          </View>
        )}
        {mode === "external" && (
          <>
            <Field label="Name" value={name} onChangeText={setName} error={errors.name} />
            <Field label="Link to their work" hint="Instagram, website or YouTube (https://)" autoCapitalize="none" keyboardType="url" value={link} onChangeText={setLink} error={errors.link} />
          </>
        )}
        {(picked || mode === "external") && (
          <>
            <Chips options={ROLES} value={role} onChange={setRole} />
            <ErrorText message={errors.form ?? errors.creator ?? errors.non_field_errors} />
            <Button title={picked ? "Send invitation" : "Add to team"} icon="user-plus" onPress={add} />
          </>
        )}
      </Card>
    </Screen>
  );
}
