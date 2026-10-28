"use client";
/**
 * Portfolio viewer: album tabs, a photo grid with a full-size viewer, and
 * embedded YouTube/Vimeo videos (D-006, D-008).
 */
import { useState } from "react";

import { mediaUrl } from "@/lib/api";
import type { Album, Photo } from "@/lib/types";

export function Portfolio({ albums }: { albums: Album[] }) {
  const [activeId, setActiveId] = useState(albums[0]?.id);
  const [viewing, setViewing] = useState<Photo | null>(null);
  const album = albums.find((item) => item.id === activeId);

  if (albums.length === 0) {
    return <p className="text-sm text-muted">No portfolio albums yet.</p>;
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {albums.map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={item.id === activeId}
            onClick={() => setActiveId(item.id)}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              item.id === activeId
                ? "border-brand-500 bg-brand-500 text-white"
                : "border-line bg-white hover:border-brand-500"
            }`}
          >
            {item.title}
            <span className="ml-1 opacity-70">({item.photos.length + item.videos.length})</span>
          </button>
        ))}
      </div>

      {album && (
        <div className="space-y-4">
          {album.description && <p className="text-sm text-muted">{album.description}</p>}
          {album.photos.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {album.photos.map((photo) => (
                <button
                  key={photo.id}
                  onClick={() => setViewing(photo)}
                  className="group relative aspect-square overflow-hidden rounded-lg bg-stone-100"
                >
                  <img
                    src={mediaUrl(photo.thumbnail) ?? ""}
                    alt={photo.caption || album.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          )}
          {album.videos.map((video) => (
            <div key={video.id} className="overflow-hidden rounded-lg bg-black">
              <iframe
                src={video.embed_url}
                title={video.title || "Portfolio video"}
                className="aspect-video w-full"
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                loading="lazy"
              />
            </div>
          ))}
        </div>
      )}

      {viewing && (
        <div
          role="dialog"
          aria-modal
          aria-label="Photo viewer"
          onClick={() => setViewing(null)}
          className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4"
        >
          <figure className="max-h-full max-w-5xl">
            <img
              src={mediaUrl(viewing.image) ?? ""}
              alt={viewing.caption || "Portfolio photo"}
              className="max-h-[85vh] w-auto rounded-lg"
            />
            {viewing.caption && (
              <figcaption className="mt-2 text-center text-sm text-white/80">
                {viewing.caption}
              </figcaption>
            )}
          </figure>
          <button className="absolute right-4 top-4 text-3xl text-white" aria-label="Close">
            ×
          </button>
        </div>
      )}
    </div>
  );
}
