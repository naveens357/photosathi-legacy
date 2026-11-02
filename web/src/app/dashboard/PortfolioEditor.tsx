"use client";
/**
 * Portfolio manager: albums by shoot type, photo uploads (compressed by the
 * server, D-006) and YouTube/Vimeo links (D-008).
 */
import { FolderPlus, ImagePlus, Images, Link2, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/Dialog";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Input,
  Loading,
  Select,
} from "@/components/ui";
import { api, ApiError, fieldErrors, mediaUrl } from "@/lib/api";
import { focusStyle } from "@/lib/format";
import type { Album, Category, Paginated } from "@/lib/types";
import { Photo } from "@/components/Photo";

type Pending = { path: string; title: string; body: string; label: string } | null;

/** One album: upload photos, add a video, delete items. */
function AlbumEditor({
  album,
  onChange,
  confirm,
}: {
  album: Album;
  onChange: () => void;
  confirm: (pending: Pending) => void;
}) {
  const [progress, setProgress] = useState<string | null>(null);
  const [failures, setFailures] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoError, setVideoError] = useState<string | null>(null);
  const [addingVideo, setAddingVideo] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setFailures([]);
    const list = Array.from(files);
    const failed: string[] = [];
    // One at a time: each photo is compressed on the server (D-006), and
    // sequential uploads keep slow mobile connections from timing out.
    for (const [index, file] of list.entries()) {
      setProgress(`Uploading ${index + 1} of ${list.length}…`);
      const form = new FormData();
      form.append("album", String(album.id));
      form.append("file", file);
      try {
        await api("/api/v1/creators/me/photos/", { method: "POST", body: form });
      } catch (err) {
        const reason =
          err instanceof ApiError
            ? err.message.replace(/^file: /, "")
            : "check your connection and try again";
        failed.push(`${file.name}: ${reason}`);
      }
    }
    setProgress(null);
    setFailures(failed);
    onChange();
  }

  async function addVideo(event: React.FormEvent) {
    event.preventDefault();
    setAddingVideo(true);
    setVideoError(null);
    try {
      await api("/api/v1/creators/me/videos/", {
        method: "POST",
        body: { album: album.id, url: videoUrl },
      });
      setVideoUrl("");
      onChange();
    } catch (err) {
      setVideoError(fieldErrors(err).url ?? fieldErrors(err).form ?? "We couldn't add that video.");
    } finally {
      setAddingVideo(false);
    }
  }

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="type-h3">{album.title}</h3>
          <p className="type-body-sm text-muted">
            {album.category_name ?? "Mixed work"} · {album.photos.length} photo
            {album.photos.length === 1 ? "" : "s"} · {album.videos.length} video
            {album.videos.length === 1 ? "" : "s"}
          </p>
        </div>
        <Button
          variant="danger"
          size="sm"
          icon={Trash2}
          onClick={() =>
            confirm({
              path: `/api/v1/creators/me/albums/${album.id}/`,
              title: `Delete the album “${album.title}”?`,
              body: `Its ${album.photos.length} photos and ${album.videos.length} video links are removed from your profile and from our server. Keep your own copies of the originals.`,
              label: "Delete album",
            })
          }
        >
          Delete album
        </Button>
      </div>

      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {album.photos.map((photo) => (
          <li
            key={photo.id}
            className="relative aspect-square overflow-hidden rounded-sm bg-sunken"
          >
            <Photo
              src={mediaUrl(photo.thumbnail) ?? ""}
              alt=""
              style={focusStyle([photo.focus_x, photo.focus_y])}
              className="h-full w-full object-cover"
            />
            {/* Always visible, not hover-only, so it works on touch screens. */}
            <button
              onClick={() =>
                confirm({
                  path: `/api/v1/creators/me/photos/${photo.id}/`,
                  title: "Delete this photo?",
                  body: "It's removed from your portfolio and from our server.",
                  label: "Delete photo",
                })
              }
              className="absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-surface/90 text-ink shadow-sm hover:bg-danger-bg hover:text-danger-text"
              aria-label="Delete photo"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </li>
        ))}
        <li>
          <label className="type-body-sm flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border-2 border-dashed border-line-strong p-2 text-center text-muted hover:border-brand hover:text-brand-text has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)]">
            <ImagePlus className="h-5 w-5" aria-hidden />
            <span aria-live="polite">{progress ?? "Add photos"}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              disabled={!!progress}
              onChange={(e) => {
                upload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </li>
      </ul>
      <p className="type-body-sm text-muted">
        JPEG, PNG or WebP up to 25 MB each. We resize photos for fast loading and remove location
        data. Keep your originals: we don&apos;t store them.
      </p>
      {failures.length > 0 && (
        <Alert tone="danger" title="Some photos weren't uploaded">
          <ul className="list-disc pl-4">
            {failures.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
          <p className="mt-1">The other photos are saved.</p>
        </Alert>
      )}

      <div className="space-y-3 border-t border-line pt-4">
        <h4 className="type-body-sm font-semibold">Videos</h4>
        {album.videos.length > 0 && (
          <ul className="space-y-1">
            {album.videos.map((video) => (
              <li key={video.id} className="type-body-sm flex items-center justify-between gap-2">
                <a
                  href={video.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 truncate text-brand-text hover:underline"
                >
                  {video.title || video.url}
                </a>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    confirm({
                      path: `/api/v1/creators/me/videos/${video.id}/`,
                      title: "Remove this video?",
                      body: "The link is removed from your portfolio. The video itself stays on YouTube, Vimeo or Google Drive.",
                      label: "Remove video",
                    })
                  }
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addVideo} className="flex flex-wrap items-start gap-2">
          <div className="min-w-56 flex-1">
            <Field
              label="YouTube, Vimeo or Google Drive link"
              hint="For Google Drive, share the file with anyone who has the link."
              error={videoError}
            >
              <Input
                type="url"
                required
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
              />
            </Field>
          </div>
          <Button
            type="submit"
            variant="secondary"
            icon={Link2}
            loading={addingVideo}
            className="mt-7"
          >
            Add video
          </Button>
        </form>
      </div>
    </Card>
  );
}

export function PortfolioEditor({ categories }: { categories: Category[] }) {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  const load = useCallback(
    () =>
      api<Paginated<Album>>("/api/v1/creators/me/albums/")
        .then((page) => setAlbums(page.results))
        .catch(() => setErrors({ form: "We couldn't load your albums. Refresh to try again." })),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api("/api/v1/creators/me/albums/", {
        method: "POST",
        body: { title, category: category || null },
      });
      setTitle("");
      setCategory("");
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!pending) return;
    const { path } = pending;
    setPending(null);
    try {
      await api(path, { method: "DELETE" });
    } finally {
      load();
    }
  }

  return (
    <div className="space-y-8">
      <Card>
        <form className="flex flex-wrap items-start gap-4" onSubmit={create}>
          <div className="min-w-56 flex-1">
            <Field
              label="New album name"
              required
              hint="For example: Weddings 2026"
              error={errors.title}
            >
              <Input
                maxLength={100}
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>
          </div>
          <div className="min-w-48">
            <Field label="Shoot type" error={errors.category}>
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
          <Button type="submit" icon={FolderPlus} loading={busy} className="mt-7">
            Create album
          </Button>
        </form>
        <div className="mt-3">
          <ErrorText message={errors.form} />
        </div>
      </Card>
      {albums === null && !errors.form && <Loading />}
      {albums?.length === 0 && (
        <EmptyState
          icon={Images}
          title="No albums yet"
          text="Create an album for each type of shoot, then add your best photos and videos."
        />
      )}
      {albums?.map((album) => (
        <AlbumEditor key={album.id} album={album} onChange={load} confirm={setPending} />
      ))}
      <ConfirmDialog
        open={pending !== null}
        title={pending?.title ?? ""}
        body={pending?.body ?? ""}
        confirmLabel={pending?.label ?? "Delete"}
        onCancel={() => setPending(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
