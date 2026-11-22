/**
 * Search-result card (same anatomy as the website, playbook §6): photo,
 * name, studio/services, place, rating with count, starting price. Save
 * and Compare sit on the photo (D-035, D-038).
 */
import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { mediaUrl } from "@/lib/api";
import { serviceNames, focusPosition } from "@/lib/format";
import { radius, space, usePalette } from "@/lib/theme";
import type { CreatorProfile } from "@/lib/types";

import { Avatar } from "./Avatar";
import { CompareButton, SaveButton } from "./Shortlist";
import { Badge, Price, Rating, Skeleton, T } from "./ui";

/**
 * One creator in the search results.
 *
 * `projectId` is set when Discover was opened from a project's "Hire for
 * this project" (D-044): the profile then opens with the booking form
 * already pointed at that project.
 */
export function CreatorCard({
  creator,
  projectId,
  reasons,
}: {
  creator: CreatorProfile;
  projectId?: string;
  /** Why the assistant suggested this creator (D-077). */
  reasons?: string[];
}) {
  const c = usePalette();
  const cover = mediaUrl(creator.cover_thumbnail);
  const place = [creator.city, creator.district].filter(Boolean).join(", ");
  // All four services (D-043), so a content creator or editor reads right.
  const services = serviceNames(creator).join(", ");
  // The Save and Compare buttons sit beside the card's own pressable area,
  // not inside it: a button inside a button is invalid on the web build.
  return (
    <View>
      <Pressable
        onPress={() =>
          router.push(projectId ? `/creator/${creator.id}?project=${projectId}` : `/creator/${creator.id}`)
        }
        accessibilityRole="button"
        accessibilityLabel={`${creator.display_name}, ${place}`}
        style={({ pressed }) => ({
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: c.line,
          backgroundColor: c.surface,
          overflow: "hidden",
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <View style={{ aspectRatio: 4 / 3, backgroundColor: c.sunken }}>
          {cover ? (
            <Image
              source={cover}
              style={{ flex: 1 }}
              contentFit="cover"
              contentPosition={focusPosition(creator.cover_focus)}
              transition={250}
            />
          ) : (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Feather name="image" size={28} color={c.muted} />
            </View>
          )}
          {!!creator.avatar && (
            <View
              style={{ position: "absolute", bottom: space.sm, left: space.sm }}
            >
              <Avatar
                name={creator.display_name}
                src={creator.avatar}
                size={40}
                ring
              />
            </View>
          )}
        </View>
        <View style={{ padding: space.lg, gap: 6 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              gap: space.sm,
            }}
          >
            <T variant="h3" style={{ flexShrink: 1 }}>
              {creator.display_name}
            </T>
            {creator.is_verified && (
              <Badge label="Verified" tone="info" icon="check-circle" />
            )}
          </View>
          <T variant="small" tone="muted">
            {creator.kind === "studio" ? "Studio · " : ""}
            {services}
            {creator.specialisation_details.length > 0 &&
              ` · ${creator.specialisation_details
                .slice(0, 2)
                .map((s) => s.name)
                .join(", ")}`}
          </T>
          <T variant="small" tone="muted">
            {place || "Location not set"}
          </T>
          {reasons && reasons.length > 0 && (
            <T variant="small" bold style={{ color: c.brandText }}>
              {reasons.join(" · ")}
            </T>
          )}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              borderTopWidth: 1,
              borderTopColor: c.line,
              paddingTop: space.sm,
            }}
          >
            <Rating
              rating={creator.average_rating}
              count={creator.review_count}
            />
            <Price amount={creator.starting_price_npr} prefix="From" />
          </View>
        </View>
      </Pressable>
      <View style={{ position: "absolute", top: space.sm, left: space.sm }}>
        <CompareButton pick={{ id: creator.id, name: creator.display_name }} />
      </View>
      <View style={{ position: "absolute", top: space.sm, right: space.sm }}>
        <SaveButton creatorId={creator.id} name={creator.display_name} />
      </View>
    </View>
  );
}

/**
 * Pulsing placeholders shaped like creator cards (D-054), shown while
 * search results load so the list doesn't jump.
 */
export function CreatorCardSkeletons({ count = 3 }: { count?: number }) {
  const c = usePalette();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Finding creators…" style={{ gap: space.lg }}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: c.line,
            backgroundColor: c.surface,
            overflow: "hidden",
          }}
        >
          <Skeleton style={{ aspectRatio: 4 / 3, borderRadius: 0 }} />
          <View style={{ padding: space.md, gap: space.sm }}>
            <Skeleton style={{ height: 18, width: "65%" }} />
            <Skeleton style={{ height: 14, width: "45%" }} />
            <Skeleton style={{ height: 14, width: "30%" }} />
          </View>
        </View>
      ))}
    </View>
  );
}
