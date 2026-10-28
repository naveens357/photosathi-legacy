"use client";
/**
 * Creator profile form: bio, location, specialisations, services, gear and
 * languages (README §3, MVP item 2; D-015).
 */
import { useState } from "react";

import {
  Button,
  Card,
  ErrorText,
  Field,
  Input,
  Select,
  SuccessText,
  Textarea,
} from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import type { Category, Choices, CreatorProfile } from "@/lib/types";

/** Add `value` to the list if missing, remove it if present. */
function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function ProfileEditor({
  profile,
  categories,
  choices,
  onSaved,
}: {
  profile: CreatorProfile;
  categories: Category[];
  choices: Choices;
  onSaved: (profile: CreatorProfile) => void;
}) {
  const [form, setForm] = useState({
    bio: profile.bio,
    district: profile.district,
    city: profile.city,
    gear: profile.gear,
    offers_photo: profile.offers_photo,
    offers_video: profile.offers_video,
    specialisations: profile.specialisations,
    languages: profile.languages,
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <form
      className="grid gap-6 lg:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        setMessage(null);
        try {
          const saved = await api<CreatorProfile>("/api/v1/creators/me/", {
            method: "PATCH",
            body: form,
          });
          onSaved(saved);
          setMessage("Profile saved.");
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Could not save.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <Card className="space-y-4">
        <Field
          label="Bio"
          hint="Introduce yourself: style, experience, what makes your work different."
        >
          <Textarea
            rows={6}
            maxLength={1000}
            value={form.bio}
            onChange={(e) => set("bio", e.target.value)}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="District">
            <Select value={form.district} onChange={(e) => set("district", e.target.value)}>
              <option value="">Choose…</option>
              {Object.entries(choices.districts).map(([province, districts]) => (
                <optgroup key={province} label={province}>
                  {districts.map((district) => (
                    <option key={district}>{district}</option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="City / area">
            <Input
              value={form.city}
              onChange={(e) => set("city", e.target.value)}
              placeholder="e.g. Lakeside"
            />
          </Field>
        </div>
        <Field label="Gear">
          <Textarea
            rows={3}
            value={form.gear}
            onChange={(e) => set("gear", e.target.value)}
            placeholder="e.g. Sony A7 IV, 24-70mm f/2.8, DJI Mini 4 Pro"
          />
        </Field>
      </Card>

      <Card className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Services</legend>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand-500"
                checked={form.offers_photo}
                onChange={(e) => set("offers_photo", e.target.checked)}
              />
              Photography
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand-500"
                checked={form.offers_video}
                onChange={(e) => set("offers_video", e.target.checked)}
              />
              Videography
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Specialisations</legend>
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => {
              const on = form.specialisations.includes(category.slug);
              return (
                <button
                  type="button"
                  key={category.id}
                  aria-pressed={on}
                  onClick={() =>
                    set("specialisations", toggle(form.specialisations, category.slug))
                  }
                  className={`rounded-full border px-3 py-1 text-sm ${
                    on
                      ? "border-brand-500 bg-brand-500 text-white"
                      : "border-line hover:border-brand-500"
                  }`}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Languages you can work in</legend>
          <div className="grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
            {choices.languages.map((language) => (
              <label key={language.value} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand-500"
                  checked={form.languages.includes(language.value)}
                  onChange={() => set("languages", toggle(form.languages, language.value))}
                />
                {language.label}
              </label>
            ))}
          </div>
        </fieldset>
        <ErrorText message={error} />
        <SuccessText message={message} />
        <Button disabled={busy}>{busy ? "Saving…" : "Save profile"}</Button>
      </Card>
    </form>
  );
}
