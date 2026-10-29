/** Multi-choice chips (e.g. specialisations, languages). */
import { Pressable, View } from "react-native";

import { space, usePalette } from "@/lib/theme";

import { T } from "./ui";

export function Toggles({
  options,
  selected,
  onChange,
}: {
  options: { value: string; label: string }[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {options.map((option) => {
        const on = selected.includes(option.value);
        return (
          <Pressable
            key={option.value}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            onPress={() =>
              onChange(on ? selected.filter((v) => v !== option.value) : [...selected, option.value])
            }
            style={{
              minHeight: 40,
              paddingHorizontal: space.md,
              borderRadius: 999,
              borderWidth: 1,
              justifyContent: "center",
              borderColor: on ? c.brand : c.line,
              backgroundColor: on ? c.brandSoft : c.surface,
            }}
          >
            <T variant="small" tone={on ? "brand" : "ink"} bold>
              {on ? "✓ " : ""}
              {option.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
