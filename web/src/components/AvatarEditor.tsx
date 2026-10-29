"use client";
/**
 * Upload or remove the signed-in person's picture (D-041): a profile
 * photo for people, a logo for studios. The server crops it to a square
 * and removes location data, so any JPEG, PNG or WebP works.
 */
import { ImagePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { User } from "@/lib/types";

import { Avatar } from "./Avatar";
import { Button, ErrorText } from "./ui";

export function AvatarEditor({ label }: { label?: string }) {
  const { user, refresh } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;
  const isStudio = user.creator_kind === "studio";
  const what = label ?? (isStudio ? "Studio logo" : "Profile photo");
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email;

  async function send(file: File | null) {
    setBusy(true);
    setError(null);
    try {
      if (file) {
        const form = new FormData();
        form.append("image", file);
        await api<User>("/api/v1/auth/me/avatar/", { method: "POST", body: form });
      } else {
        await api<User>("/api/v1/auth/me/avatar/", { method: "DELETE" });
      }
      await refresh();
    } catch (err) {
      const errors = fieldErrors(err);
      setError(errors.image ?? errors.form ?? "That didn't upload. Please try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      <Avatar name={name} src={user.avatar} size="xl" />
      <div className="space-y-2">
        <p className="type-body font-semibold">{what}</p>
        <p className="type-body-sm text-muted">
          {isStudio
            ? "Shown on your profile, search cards and chats. A square logo works best."
            : "Shown next to your name on PhotoSathi. JPEG, PNG or WebP."}
        </p>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          id="avatar-file"
          onChange={(e) => send(e.target.files?.[0] ?? null)}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            icon={ImagePlus}
            loading={busy}
            onClick={() => input.current?.click()}
          >
            {user.avatar ? "Change" : "Upload"}
          </Button>
          {user.avatar && (
            <Button
              size="sm"
              variant="ghost"
              icon={Trash2}
              disabled={busy}
              onClick={() => send(null)}
            >
              Remove
            </Button>
          )}
        </div>
        <ErrorText message={error} />
      </div>
    </div>
  );
}
