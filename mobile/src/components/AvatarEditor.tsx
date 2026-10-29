/**
 * Change or remove your picture from the phone (D-041): a profile photo,
 * or a studio's logo. The server crops it square and strips location
 * data, so any photo from the camera roll works.
 */
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Platform, View } from "react-native";

import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { space } from "@/lib/theme";

import { Avatar } from "./Avatar";
import { Button, ErrorText, T } from "./ui";

export function AvatarEditor() {
  const { user, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;
  const isStudio = user.creator_kind === "studio";
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email;

  async function pick() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("PhotoSathi needs access to your photos to set a picture.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true, // Lets people frame the square crop themselves.
      aspect: [1, 1],
      quality: 1,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    const form = new FormData();
    if (Platform.OS === "web" && asset.file) {
      form.append("image", asset.file);
    } else {
      form.append("image", {
        uri: asset.uri,
        name: asset.fileName ?? "picture.jpg",
        type: asset.mimeType ?? "image/jpeg",
      } as unknown as Blob);
    }
    await send(() => api("/api/v1/auth/me/avatar/", { method: "POST", body: form }));
  }

  async function send(request: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await request();
      await refresh();
    } catch (err) {
      const errors = fieldErrors(err);
      setError(errors.image ?? errors.form ?? "That didn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.lg }}>
      <Avatar name={name} src={user.avatar} size={72} />
      <View style={{ flex: 1, gap: space.sm }}>
        <T variant="small" tone="muted">
          {isStudio ? "Studio logo, shown on your profile and cards" : "Profile photo"}
        </T>
        <Button
          title={user.avatar ? "Change picture" : "Add picture"}
          icon="camera"
          variant="secondary"
          loading={busy}
          onPress={pick}
        />
        {user.avatar && (
          <Button
            title="Remove"
            variant="ghost"
            disabled={busy}
            onPress={() => send(() => api("/api/v1/auth/me/avatar/", { method: "DELETE" }))}
          />
        )}
        <ErrorText message={error} />
      </View>
    </View>
  );
}
