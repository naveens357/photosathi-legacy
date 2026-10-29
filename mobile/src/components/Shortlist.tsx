/**
 * Save (heart) and Compare controls for the phone app (D-035, D-038),
 * plus the bar that appears on Discover once a creator is picked to
 * compare. They mirror the website's buttons.
 */
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { COMPARE_LIMIT, type ComparePick, useShortlists } from "@/lib/shortlists";
import { fonts, radius, space, usePalette } from "@/lib/theme";

import { Button } from "./ui";

/** Round heart on a card photo, or a full-width button on a profile. */
export function SaveButton({
  creatorId,
  name,
  full = false,
}: {
  creatorId: number;
  name: string;
  full?: boolean;
}) {
  const c = usePalette();
  const { saved, toggleSaved } = useShortlists();
  const isSaved = saved.has(creatorId);
  if (full) {
    return (
      <Button
        title={isSaved ? "Saved" : "Save"}
        icon="heart"
        variant="secondary"
        onPress={() => toggleSaved(creatorId)}
      />
    );
  }
  return (
    <Pressable
      onPress={() => toggleSaved(creatorId)}
      accessibilityRole="button"
      accessibilityLabel={isSaved ? `Remove ${name} from saved` : `Save ${name}`}
      accessibilityState={{ selected: isSaved }}
      hitSlop={6}
      style={{
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: c.surface,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Feather name="heart" size={18} color={isSaved ? c.dangerText : c.ink} />
      {isSaved && (
        // Feather has no filled heart; a dot marks the saved state too.
        <View
          style={{
            position: "absolute",
            bottom: 6,
            width: 5,
            height: 5,
            borderRadius: 3,
            backgroundColor: c.dangerText,
          }}
        />
      )}
    </Pressable>
  );
}

/** "Compare" chip on a card photo, or a full-width button on a profile. */
export function CompareButton({ pick, full = false }: { pick: ComparePick; full?: boolean }) {
  const c = usePalette();
  const { picks, togglePick } = useShortlists();
  const selected = picks.some((p) => p.id === pick.id);
  if (full) {
    return (
      <Button
        title={selected ? "Comparing" : "Compare"}
        icon={selected ? "check" : "plus"}
        variant="secondary"
        onPress={() => togglePick(pick)}
      />
    );
  }
  return (
    <Pressable
      onPress={() => togglePick(pick)}
      accessibilityRole="button"
      accessibilityLabel={`${selected ? "Stop comparing" : "Compare"} ${pick.name}`}
      accessibilityState={{ selected }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        height: 34,
        paddingHorizontal: 10,
        borderRadius: radius.sm,
        backgroundColor: selected ? c.brand : c.surface,
      }}
    >
      <Feather name={selected ? "check" : "plus"} size={14} color={selected ? c.onBrand : c.ink} />
      <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: selected ? c.onBrand : c.ink }}>
        {selected ? "Comparing" : "Compare"}
      </Text>
    </Pressable>
  );
}

/** Bar at the bottom of Discover listing the picks. */
export function CompareBar() {
  const c = usePalette();
  const { picks, removePick } = useShortlists();
  if (picks.length === 0) return null;
  const ready = picks.length === COMPARE_LIMIT;
  return (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: c.line,
        backgroundColor: c.surface,
        padding: space.md,
        gap: space.sm,
      }}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {picks.map((pick) => (
          <Pressable
            key={pick.id}
            onPress={() => removePick(pick.id)}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${pick.name} from comparison`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 10,
              height: 34,
              borderRadius: radius.sm,
              backgroundColor: c.sunken,
            }}
          >
            <Text numberOfLines={1} style={{ fontFamily: fonts.semibold, color: c.ink, maxWidth: 130 }}>
              {pick.name}
            </Text>
            <Feather name="x" size={14} color={c.muted} />
          </Pressable>
        ))}
        {!ready && (
          <Text style={{ fontFamily: fonts.regular, color: c.muted, alignSelf: "center" }}>
            Pick one more to compare.
          </Text>
        )}
      </View>
      {ready && (
        <Button
          title="Compare now"
          icon="columns"
          onPress={() => router.push(`/compare?ids=${picks.map((p) => p.id).join(",")}`)}
        />
      )}
    </View>
  );
}
