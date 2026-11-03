/**
 * Compare two creators side by side (D-035), the phone version of the
 * website's /compare page: price, rating, type, place, services, shoot
 * types, languages, packages, portfolio, gear and studio team, plus
 * self-reported followers for content creators (D-043). "Lower
 * price" and "Higher rated" only show when one is clearly ahead.
 */
import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { Button, Empty, Loading, Price, Rating, Screen, T } from "@/components/ui";
import { api, mediaUrl } from "@/lib/api";
import { formatCount, serviceNames, TEAM_ROLE_LABEL, focusPosition } from "@/lib/format";
import { radius, space, usePalette } from "@/lib/theme";
import type { CreatorDetail } from "@/lib/types";

/** Index of the single best value, or null for a tie or missing data. */
function best(values: (number | null)[], prefer: "low" | "high"): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return null;
  const target = prefer === "low" ? Math.min(...present) : Math.max(...present);
  const winners = values.flatMap((v, i) => (v === target ? [i] : []));
  return winners.length === 1 ? winners[0] : null;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function CompareScreen() {
  const c = usePalette();
  const { ids = "" } = useLocalSearchParams<{ ids: string }>();
  const [creators, setCreators] = useState<CreatorDetail[] | null>(null);

  useEffect(() => {
    const wanted = [...new Set(ids.split(",").map(Number))].filter((n) => n > 0).slice(0, 2);
    Promise.all(wanted.map((id) => api<CreatorDetail>(`/api/v1/creators/${id}/`).catch(() => null)))
      .then((list) => setCreators(list.filter((x): x is CreatorDetail => x !== null)))
      .catch(() => setCreators([]));
  }, [ids]);

  if (creators === null) return <Loading />;
  if (creators.length < 2) {
    return (
      <Screen>
        <Empty
          icon="columns"
          title="Pick two creators to compare"
          text="Tap Compare on two creators in Discover, then Compare now."
          action={<Button title="Back to Discover" onPress={() => router.back()} />}
        />
      </Screen>
    );
  }

  const cheaper = best(creators.map((x) => x.starting_price_npr), "low");
  const rated = best(creators.map((x) => (x.review_count > 0 ? x.average_rating : null)), "high");
  const win = (text: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Feather name="award" size={14} color={c.successText} />
      <T variant="small" bold style={{ color: c.successText }}>
        {text}
      </T>
    </View>
  );
  const list = (items: string[], empty: string) => (
    <T variant="small" tone={items.length ? "ink" : "muted"}>
      {items.length ? items.join(", ") : empty}
    </T>
  );

  const rows: { label: string; cell: (x: CreatorDetail, i: number) => React.ReactNode }[] = [
    {
      label: "Starting price",
      cell: (x, i) => (
        <>
          <Price amount={x.starting_price_npr} />
          {cheaper === i && win("Lower price")}
        </>
      ),
    },
    {
      label: "Rating",
      cell: (x, i) => (
        <>
          <Rating rating={x.average_rating} count={x.review_count} />
          {rated === i && win("Higher rated")}
        </>
      ),
    },
    {
      label: "Type",
      cell: (x) => (
        <T variant="small">
          {x.kind === "studio" ? "Studio" : "Freelancer"}
          {x.is_verified ? " · Verified" : ""}
        </T>
      ),
    },
    { label: "Location", cell: (x) => list([[x.city, x.district].filter(Boolean).join(", ")].filter(Boolean), "Not set") },
    {
      label: "Services",
      cell: (x) => list(serviceNames(x), "Not set"),
    },
    {
      label: "Followers",
      cell: (x) => (
        <T variant="small" tone={x.followers !== null ? "ink" : "muted"}>
          {x.followers !== null
            ? `${formatCount(x.followers)} ${x.followers_checked ? "(checked)" : "(self-reported)"}`
            : "Not listed"}
        </T>
      ),
    },
    {
      label: "Average views",
      cell: (x) => (
        <T variant="small" tone={x.avg_views !== null ? "ink" : "muted"}>
          {x.avg_views !== null
            ? `${formatCount(x.avg_views)} ${x.followers_checked ? "(checked)" : "(self-reported)"}`
            : "Not listed"}
        </T>
      ),
    },
    { label: "Shoot types", cell: (x) => list(x.specialisation_details.map((s) => s.name), "Not set") },
    { label: "Languages", cell: (x) => list(x.languages.map(cap), "Not set") },
    {
      label: "Packages",
      cell: (x) => {
        const active = x.packages.filter((p) => p.is_active);
        if (active.length === 0) return <T variant="small" tone="muted">None listed</T>;
        return active.map((p) => (
          <View key={p.id} style={{ backgroundColor: c.sunken, borderRadius: radius.sm, padding: space.sm }}>
            <T variant="small" bold>
              {p.title}
            </T>
            <Price amount={p.price_npr} rate={p.rate_type} />
          </View>
        ));
      },
    },
    {
      label: "Portfolio",
      cell: (x) => {
        const photos = x.albums.reduce((n, a) => n + a.photos.length, 0);
        const videos = x.albums.reduce((n, a) => n + a.videos.length, 0);
        return <T variant="small">{`${photos} photos · ${videos} videos`}</T>;
      },
    },
    { label: "Gear", cell: (x) => <T variant="small" tone={x.gear ? "ink" : "muted"}>{x.gear || "Not listed"}</T> },
  ];
  if (creators.some((x) => x.kind === "studio")) {
    rows.push({
      label: "Team",
      cell: (x) =>
        x.kind !== "studio"
          ? list([], "Works alone")
          : list(x.team.map((m) => `${m.display_name} (${TEAM_ROLE_LABEL[m.role]})`), "Not listed"),
    });
  }

  return (
    <Screen>
      <View style={{ flexDirection: "row", gap: space.md }}>
        {creators.map((x) => {
          const cover = mediaUrl(x.cover_thumbnail);
          return (
            <View key={x.id} style={{ flex: 1, gap: space.sm }}>
              <View style={{ aspectRatio: 4 / 3, borderRadius: radius.sm, overflow: "hidden", backgroundColor: c.sunken }}>
                {cover && (
                  <Image
                    source={cover}
                    style={{ flex: 1 }}
                    contentFit="cover"
                    contentPosition={focusPosition(x.cover_focus)}
                    transition={250}
                  />
                )}
              </View>
              <T bold numberOfLines={2}>
                {x.display_name}
              </T>
              <Button title="View" onPress={() => router.push(`/creator/${x.id}`)} />
            </View>
          );
        })}
      </View>
      {rows.map((row) => (
        <View key={row.label} style={{ gap: space.sm }}>
          <View style={{ backgroundColor: c.sunken, paddingHorizontal: space.sm, paddingVertical: 6, borderRadius: radius.sm }}>
            <T variant="small" bold tone="muted">
              {row.label}
            </T>
          </View>
          <View style={{ flexDirection: "row", gap: space.md }}>
            {creators.map((x, i) => (
              <View key={x.id} style={{ flex: 1, gap: 6 }}>
                {row.cell(x, i)}
              </View>
            ))}
          </View>
        </View>
      ))}
      <Button
        title="Ask both for a price"
        icon="send"
        onPress={() => router.push(`/ask-prices?creators=${creators.map((x) => x.id).join(",")}`)}
      />
    </Screen>
  );
}
