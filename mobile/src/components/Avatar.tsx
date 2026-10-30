/**
 * Round profile picture or studio logo (D-041), with initials when there
 * is none. Decorative: the name is always written beside it.
 */
import { Image } from "expo-image";
import { Text, View } from "react-native";

import { mediaUrl } from "@/lib/api";
import { initials } from "@/lib/format";
import { fonts, usePalette } from "@/lib/theme";

export function Avatar({
  name,
  src,
  size = 40,
  ring = false,
}: {
  name: string;
  src: string | null | undefined;
  size?: number;
  /** A white ring, for pictures sitting on a photo. */
  ring?: boolean;
}) {
  const c = usePalette();
  const url = mediaUrl(src);
  const box = {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: c.sunken,
    borderWidth: ring ? 2 : 0,
    borderColor: c.surface,
    overflow: "hidden" as const,
  };
  if (url) {
    return (
      <View style={box} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Image source={url} style={{ flex: 1 }} contentFit="cover" transition={250} />
      </View>
    );
  }
  return (
    <View
      style={[box, { alignItems: "center", justifyContent: "center" }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Text style={{ fontFamily: fonts.semibold, fontSize: size * 0.36, color: c.ink }}>
        {initials(name)}
      </Text>
    </View>
  );
}
