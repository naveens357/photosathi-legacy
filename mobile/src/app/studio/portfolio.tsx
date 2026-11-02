/**
 * Portfolio on the phone: create albums, upload photos straight from the
 * camera roll (compressed by the server, D-006) and add video links (D-008).
 */
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";

import { Alert, Button, Card, Empty, ErrorText, Field, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors, mediaUrl } from "@/lib/api";
import { focusPosition } from "@/lib/format";
import { radius, space, usePalette } from "@/lib/theme";
import type { Album, Paginated } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/** Build the multipart body for one picked photo. */
async function photoForm(albumId: number, asset: ImagePicker.ImagePickerAsset): Promise<FormData> {
  const form = new FormData();
  form.append("album", String(albumId));
  if (Platform.OS === "web" && asset.file) {
    form.append("file", asset.file); // Web preview: a real File object.
  } else {
    // React Native: a { uri, name, type } object is read from disk on upload.
    form.append("file", {
      uri: asset.uri,
      name: asset.fileName ?? "photo.jpg",
      type: asset.mimeType ?? "image/jpeg",
    } as unknown as Blob);
  }
  return form;
}

function AlbumCard({ album, onChange }: { album: Album; onChange: () => void }) {
  const c = usePalette();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState("");

  async function pickAndUpload() {
    setError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("PhotoSathi needs access to your photos to upload them.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      quality: 1, // The server does the compression (D-006).
    });
    if (result.canceled) return;
    const failed: string[] = [];
    for (const [index, asset] of result.assets.entries()) {
      setStatus(`Uploading ${index + 1} of ${result.assets.length}…`);
      try {
        await api("/api/v1/creators/me/photos/", { method: "POST", body: await photoForm(album.id, asset) });
      } catch (err) {
        failed.push(fieldErrors(err).file ?? fieldErrors(err).form ?? "upload failed");
      }
    }
    setStatus(null);
    if (failed.length) setError(`${failed.length} photo(s) weren't uploaded: ${failed[0]}`);
    onChange();
  }

  async function call(path: string, method: string, body?: object) {
    setError(null);
    try {
      await api(path, { method, body });
      onChange();
      return true;
    } catch (err) {
      setError(fieldErrors(err).url ?? fieldErrors(err).form ?? "That didn't work.");
      return false;
    }
  }

  return (
    <Card>
      <SectionTitle title={album.title} />
      <T variant="small" tone="muted">
        {album.category_name ?? "Mixed work"} · {album.photos.length} photos · {album.videos.length} videos
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
        {album.photos.map((photo) => (
          <Pressable
            key={photo.id}
            onLongPress={() => call(`/api/v1/creators/me/photos/${photo.id}/`, "DELETE")}
            accessibilityLabel="Photo. Long-press to delete."
            style={{ width: "31%", aspectRatio: 1, borderRadius: radius.sm, overflow: "hidden", backgroundColor: c.sunken }}
          >
            <Image
              source={mediaUrl(photo.thumbnail)}
              style={{ flex: 1 }}
              contentFit="cover"
              contentPosition={focusPosition([photo.focus_x, photo.focus_y])}
              transition={250}
            />
          </Pressable>
        ))}
      </View>
      {album.photos.length > 0 && (
        <T variant="caption" tone="muted">
          Long-press a photo to delete it.
        </T>
      )}
      {status && <Alert tone="info">{status}</Alert>}
      <Button title="Add photos" icon="image" variant="secondary" onPress={pickAndUpload} disabled={!!status} />
      <T variant="caption" tone="muted">
        We resize photos for fast loading and remove location data. Keep your originals.
      </T>
      <Field label="YouTube, Vimeo or Google Drive link" hint="For Google Drive, share the file with anyone who has the link." autoCapitalize="none" keyboardType="url" value={videoUrl} onChangeText={setVideoUrl} />
      <Button
        title="Add video"
        icon="video"
        variant="secondary"
        disabled={!videoUrl}
        onPress={async () => {
          if (await call("/api/v1/creators/me/videos/", "POST", { album: album.id, url: videoUrl })) setVideoUrl("");
        }}
      />
      <ErrorText message={error} />
      <Button title="Delete album" variant="danger" onPress={() => call(`/api/v1/creators/me/albums/${album.id}/`, "DELETE")} />
    </Card>
  );
}

export default function Portfolio() {
  const { data, loading, reload } = useApi<Paginated<Album>>("/api/v1/creators/me/albums/");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <Screen>
      <Card>
        <Field label="New album name" placeholder="e.g. Weddings 2026" value={title} onChangeText={setTitle} />
        <ErrorText message={error} />
        <Button
          title="Create album"
          icon="folder-plus"
          disabled={!title}
          onPress={async () => {
            setError(null);
            try {
              await api("/api/v1/creators/me/albums/", { method: "POST", body: { title } });
              setTitle("");
              reload();
            } catch (err) {
              setError(fieldErrors(err).title ?? fieldErrors(err).form ?? "Couldn't create the album.");
            }
          }}
        />
      </Card>
      {loading && !data && <Loading />}
      {data?.results.length === 0 && (
        <Empty icon="image" title="No albums yet" text="Create an album for each type of shoot, then add your best work." />
      )}
      {data?.results.map((album) => <AlbumCard key={album.id} album={album} onChange={reload} />)}
    </Screen>
  );
}
