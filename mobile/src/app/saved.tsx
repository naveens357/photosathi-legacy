/** Saved creators (D-038): the account's shortlist, as Discover cards. */
import { router } from "expo-router";

import { CreatorCard } from "@/components/CreatorCard";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Button, Empty, ErrorText, Loading, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import type { CreatorProfile } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function SavedList() {
  const { data, loading, error, reload } = useApi<CreatorProfile[]>("/api/v1/favourites/");
  return (
    <Screen onRefresh={reload} refreshing={loading && !!data}>
      <ErrorText message={error} />
      {loading && !data && <Loading />}
      {data?.length === 0 && (
        <Empty
          icon="heart"
          title="Nothing saved yet"
          text="Tap the heart on a creator to keep them here."
          action={<Button title="Find creators" onPress={() => router.push("/")} />}
        />
      )}
      {data && data.length >= 2 && (
        <Button title="Ask for prices" icon="send" variant="secondary" onPress={() => router.push("/ask-prices")} />
      )}
      {data?.map((creator) => <CreatorCard key={creator.id} creator={creator} />)}
    </Screen>
  );
}

export default function SavedScreen() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <SignInPrompt what="your saved creators" />;
  return <SavedList />;
}
