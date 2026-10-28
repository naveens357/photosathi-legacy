"use client";
/**
 * Portfolio manager: albums by shoot type, photo uploads (compressed by the
 * server, D-006) and YouTube/Vimeo links (D-008).
 */
import { useEffect, useState } from "react";

import { Badge, Button, Card, ErrorText, Field, Input, Select } from "@/components/ui";
import { api, ApiError, mediaUrl } from "@/lib/api";
import type { Album, Category, Paginated } from "@/lib/types";

/** One album: upload photos, add a video, delete items. */
function AlbumEditor({ album, onChange }: { album: Album; onChange: () => void }) {
  const [uploading, setUploading] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files);
    // One at a time: each photo is compressed on the server (D-006), and
    // sequential uploads keep mobile connections from timing out.
    for (const [index, file] of list.entries()) {
      setUploading(`Uploading ${index + 1} of ${list.length}…`);
      const form = new FormData();
      form.append("album", String(album.id));
      form.append("file", file);
      try {
        await api("/api/v1/creators/me/photos/", { method: "POST", body: form });
      } catch (err) {
        setError(`${file.name}: ${err instanceof ApiError ? err.message : "upload failed"}`);
      }
    }
    setUploading(null);
    onChange();
  }

  async function addVideo(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api("/api/v1/creators/me/videos/", {
        method: "POST",
        body: { album: album.id, url: videoUrl },
      });
      setVideoUrl("");
      onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add the video.");
    }
  }

  async function remove(path: string, label: string) {
    if (!window.confirm(`Delete this ${label}?`)) return;
    await api(path, { method: "DELETE" });
    onChange();
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold">{album.title}</h3>
          {album.category_name && <Badge tone="brand">{album.category_name}</Badge>}
        </div>
        <Button
          variant="danger"
          onClick={() =>
            remove(`/api/v1/creators/me/albums/${album.id}/`, "album and everything in it")
          }
        >
          Delete album
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {album.photos.map((photo) => (
          <div
            key={photo.id}
            className="group relative aspect-square overflow-hidden rounded-lg bg-stone-100"
          >
            <img
              src={mediaUrl(photo.thumbnail) ?? ""}
              alt=""
              className="h-full w-full object-cover"
            />
            <button
              onClick={() => remove(`/api/v1/creators/me/photos/${photo.id}/`, "photo")}
              className="absolute right-1 top-1 hidden rounded bg-black/70 px-1.5 text-xs text-white group-hover:block"
            >
              Delete
            </button>
          </div>
        ))}
        <label className="grid aspect-square cursor-pointer place-items-center rounded-lg border-2 border-dashed border-line text-center text-xs text-muted hover:border-brand-500">
          <span>{uploading ?? "+ Add photos"}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            disabled={!!uploading}
            onChange={(e) => upload(e.target.files)}
          />
        </label>
      </div>
      <p className="text-xs text-muted">
        JPEG, PNG or WebP up to 25 MB. We resize to 2048 px WebP and remove location data from
        photos.
      </p>

      {album.videos.length > 0 && (
        <ul className="space-y-1 text-sm">
          {album.videos.map((video) => (
            <li key={video.id} className="flex items-center justify-between gap-2">
              <a
                href={video.url}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-brand-600 hover:underline"
              >
                {video.url}
              </a>
              <button
                onClick={() => remove(`/api/v1/creators/me/videos/${video.id}/`, "video")}
                className="text-xs text-red-700 hover:underline"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={addVideo} className="flex gap-2">
        <Input
          type="url"
          required
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
          placeholder="YouTube or Vimeo link"
          aria-label="Video link"
        />
        <Button variant="secondary">Add video</Button>
      </form>
      <ErrorText message={error} />
    </Card>
  );
}

export function PortfolioEditor({ categories }: { categories: Category[] }) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<Paginated<Album>>("/api/v1/creators/me/albums/").then((page) => setAlbums(page.results));
  useEffect(() => {
    load();
  }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api("/api/v1/creators/me/albums/", {
        method: "POST",
        body: { title, category: category || null },
      });
      setTitle("");
      setCategory("");
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the album.");
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <form className="flex flex-wrap items-end gap-3" onSubmit={create}>
          <div className="min-w-48 flex-1">
            <Field label="New album">
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weddings 2026"
              />
            </Field>
          </div>
          <div className="min-w-48">
            <Field label="Shoot type">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Mixed</option>
                {categories.map((item) => (
                  <option key={item.id} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button>Create album</Button>
        </form>
        <ErrorText message={error} />
      </Card>
      {albums.length === 0 && <p className="text-sm text-muted">No albums yet.</p>}
      {albums.map((album) => (
        <AlbumEditor key={album.id} album={album} onChange={load} />
      ))}
    </div>
  );
}
