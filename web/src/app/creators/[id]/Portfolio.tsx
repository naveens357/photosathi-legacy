"use client";
/**
 * Portfolio viewer: album tabs, a photo grid, a full-size viewer with
 * keyboard navigation, and embedded YouTube/Vimeo videos (D-006, D-008).
 */
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { useEffect, useState } from "react";

import { Dialog } from "@/components/Dialog";
import { EmptyState } from "@/components/ui";
import { mediaUrl } from "@/lib/api";
import type { Album } from "@/lib/types";
import { Photo } from "@/components/Photo";

export function Portfolio({ albums, creatorName }: { albums: Album[]; creatorName: string }) {
  const [activeId, setActiveId] = useState(albums[0]?.id);
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);
  const album = albums.find((item) => item.id === activeId);
  const photos = album?.photos ?? [];
  const viewing = viewingIndex === null ? null : photos[viewingIndex];

  // Arrow keys move between photos while the viewer is open.
  useEffect(() => {
    if (viewingIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight")
        setViewingIndex((i) => (i === null ? i : (i + 1) % photos.length));
      if (event.key === "ArrowLeft")
        setViewingIndex((i) => (i === null ? i : (i - 1 + photos.length) % photos.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewingIndex, photos.length]);

  if (albums.length === 0) {
    return (
      <EmptyState
        icon={ImageOff}
        title="No portfolio yet"
        text={`${creatorName} hasn't added any work yet.`}
      />
    );
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Albums">
        {albums.map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={item.id === activeId}
            onClick={() => setActiveId(item.id)}
            className={`type-body-sm h-10 rounded-full border px-4 font-medium ${
              item.id === activeId
                ? "border-brand bg-brand-soft text-brand-text"
                : "border-line bg-surface hover:border-brand"
            }`}
          >
            {item.title}
          </button>
        ))}
      </div>

      {album && (
        <div role="tabpanel" className="space-y-4">
          <p className="type-body-sm text-muted">
            {album.category_name ?? "Mixed work"} · {album.photos.length} photo
            {album.photos.length === 1 ? "" : "s"}
            {album.videos.length > 0 &&
              ` · ${album.videos.length} video${album.videos.length === 1 ? "" : "s"}`}
          </p>
          {album.description && <p className="type-body prose-width">{album.description}</p>}
          {photos.length > 0 && (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {photos.map((photo, index) => (
                <li key={photo.id}>
                  <button
                    onClick={() => setViewingIndex(index)}
                    className="group block aspect-[4/3] w-full overflow-hidden rounded-sm bg-sunken"
                    aria-label={`Open photo ${index + 1} of ${photos.length}${photo.caption ? `: ${photo.caption}` : ""}`}
                  >
                    <Photo
                      src={mediaUrl(photo.thumbnail) ?? ""}
                      alt=""
                      loading="lazy"
                      width={400}
                      height={300}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {album.videos.map((video) => (
            <div key={video.id} className="overflow-hidden rounded-sm bg-black">
              <iframe
                src={video.embed_url}
                title={video.title || `Video by ${creatorName}`}
                className="aspect-video w-full"
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                loading="lazy"
              />
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={viewing !== undefined && viewing !== null}
        onClose={() => setViewingIndex(null)}
        title={`${album?.title ?? "Photo"} · ${(viewingIndex ?? 0) + 1} of ${photos.length}`}
        wide
      >
        {viewing && (
          <figure>
            <Photo
              loading="eager"
              key={viewing.id}
              src={mediaUrl(viewing.image) ?? ""}
              alt={viewing.caption || `Photo by ${creatorName}`}
              width={viewing.width}
              height={viewing.height}
              className="mx-auto max-h-[70vh] w-auto rounded-sm"
            />
            {viewing.caption && (
              <figcaption className="type-body-sm mt-2 text-center text-muted">
                {viewing.caption}
              </figcaption>
            )}
            {photos.length > 1 && (
              <div className="mt-4 flex justify-center gap-2">
                <button
                  onClick={() =>
                    setViewingIndex((viewingIndex! - 1 + photos.length) % photos.length)
                  }
                  className="type-body-sm flex h-10 items-center gap-1 rounded-sm border border-line-strong px-3 font-medium hover:bg-sunken"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                  Previous
                </button>
                <button
                  onClick={() => setViewingIndex((viewingIndex! + 1) % photos.length)}
                  className="type-body-sm flex h-10 items-center gap-1 rounded-sm border border-line-strong px-3 font-medium hover:bg-sunken"
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              </div>
            )}
          </figure>
        )}
      </Dialog>
    </div>
  );
}
