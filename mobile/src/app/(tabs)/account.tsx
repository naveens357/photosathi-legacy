/**
 * Account tab: who is signed in, and for creators and studios the links
 * to manage their profile, packages, portfolio, team and invitations
 * (D-032: the full app serves every role, not only clients).
 */
import { Feather } from "@expo/vector-icons";
import { type Href, router } from "expo-router";
import { Pressable, View } from "react-native";

import { AvatarEditor } from "@/components/AvatarEditor";
import { SignInPrompt } from "@/components/SignInPrompt";
import { VerifyEmailCard } from "@/components/VerifyEmailCard";
import { Badge, Button, Card, type IconName, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { space, usePalette } from "@/lib/theme";
import type { CreatorProfile } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function Row({ icon, title, text, href }: { icon: IconName; title: string; text: string; href: Href }) {
  const c = usePalette();
  return (
    <Pressable onPress={() => router.push(href)} accessibilityRole="button">
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Feather name={icon} size={20} color={c.brandText} />
        <View style={{ flex: 1 }}>
          <T bold>{title}</T>
          <T variant="small" tone="muted">
            {text}
          </T>
        </View>
        <Feather name="chevron-right" size={18} color={c.muted} />
      </Card>
    </Pressable>
  );
}

function CreatorTools() {
  const { data: profile } = useApi<CreatorProfile>("/api/v1/creators/me/");
  const isStudio = profile?.kind === "studio";
  return (
    <>
      <SectionTitle title={isStudio ? "Your studio" : "Your creator profile"} />
      {profile && (
        <Row icon="eye" title="View public profile" text="See what clients see" href={`/creator/${profile.id}`} />
      )}
      <Row icon="edit-3" title="Profile" text="Bio, location, specialisations, languages" href="/studio/profile" />
      <Row icon="tag" title="Packages" text="Your services and NPR prices" href="/studio/packages" />
      <Row icon="image" title="Portfolio" text="Albums, photos and video links" href="/studio/portfolio" />
      <Row icon="calendar" title="Availability" text="Mark days you can't take bookings" href="/studio/availability" />
      {isStudio ? (
        <Row icon="users" title="Team" text="Invite creators or list your people" href="/studio/team" />
      ) : (
        <Row icon="home" title="Studio invitations" text="Studios that want you on their team" href="/studio/invitations" />
      )}
      {/* D-078: jobs (incl. outside ones), tasks, money and stock. */}
      <Row icon="briefcase" title="Business manager" text="Jobs, tasks, money and stock" href="/business" />
      <Row icon="check-square" title="My tasks" text="Work studios gave you" href="/business/tasks" />
    </>
  );
}

export default function AccountTab() {
  const { user, loading, logout } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <SignInPrompt what="your account" />;
  return (
    <Screen>
      <Card>
        <T variant="h2">{user.first_name || user.email}</T>
        <T tone="muted">{user.email}</T>
        <Badge label={user.creator_kind === "studio" ? "Studio" : user.role} tone="brand" />
        <AvatarEditor />
      </Card>
      <VerifyEmailCard />
      <Row icon="heart" title="Saved creators" text="Your shortlist" href="/saved" />
      {/* Everyone can be on a project team; clients and studios start them (D-044). */}
      <Row icon="folder" title="Projects" text="Briefs, hired teams and group chats" href="/projects" />
      <Row icon="calendar" title="Who's free?" text="Freelancers free on the days you pick" href="/available" />
      <Row icon="help-circle" title="PhotoSathi Helper" text="Find creators or ask how things work" href="/helper" />
      <Row icon="lock" title="Password" text="Change your password" href="/password" />
      {user.role === "creator" && <CreatorTools />}
      {user.role === "admin" && (
        <T tone="muted">Admin tools (verification, reports, categories) are in the Django admin on the website.</T>
      )}
      <Button title="Log out" variant="secondary" icon="log-out" onPress={logout} />
      <T variant="caption" tone="muted">
        PhotoSathi · prices in NPR
      </T>
    </Screen>
  );
}
