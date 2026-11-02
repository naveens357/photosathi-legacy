"use client";
/**
 * Creator profile form: bio, location, specialisations, services, gear and
 * languages (README §3, MVP item 2; D-015). Content creators, influencers
 * and editors also tick those services and add their social pages and a
 * self-reported follower count (D-043).
 */
import { useState } from "react";

import {
  Button,
  Card,
  Checkbox,
  ErrorText,
  Field,
  Input,
  Select,
  SuccessText,
  Textarea,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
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
    business_name: profile.business_name,
    website: profile.website,
    bio: profile.bio,
    district: profile.district,
    city: profile.city,
    gear: profile.gear,
    offers_photo: profile.offers_photo,
    offers_video: profile.offers_video,
    offers_content: profile.offers_content,
    offers_editing: profile.offers_editing,
    offers_drone: profile.offers_drone,
    account_public: profile.account_public,
    avg_views: profile.avg_views === null ? "" : String(profile.avg_views),
    instagram_url: profile.instagram_url,
    tiktok_url: profile.tiktok_url,
    youtube_url: profile.youtube_url,
    // Kept as text while typing; sent as a number or null (empty).
    followers: profile.followers === null ? "" : String(profile.followers),
    specialisations: profile.specialisations,
    languages: profile.languages,
    content_niches: profile.content_niches,
    map_location: profile.map_location,
  });
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setMessage(null);
    setForm((current) => ({ ...current, [key]: value }));
  };

  return (
    <form
      className="grid gap-6 lg:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setErrors({});
        setMessage(null);
        try {
          const saved = await api<CreatorProfile>("/api/v1/creators/me/", {
            method: "PATCH",
            body: {
              ...form,
              followers: form.followers ? Number(form.followers) : null,
              avg_views: form.avg_views ? Number(form.avg_views) : null,
            },
          });
          onSaved(saved);
          setMessage("Profile saved. Clients see the changes straight away.");
        } catch (err) {
          setErrors(fieldErrors(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Card className="space-y-5">
        <h2 className="type-h3">{profile.kind === "studio" ? "About the studio" : "About you"}</h2>
        {profile.kind === "studio" && (
          <Field
            label="Studio name"
            required
            hint="Shown to clients instead of your personal name."
            error={errors.business_name}
          >
            <Input
              required
              maxLength={120}
              value={form.business_name}
              onChange={(e) => set("business_name", e.target.value)}
            />
          </Field>
        )}
        <Field
          label="Bio"
          hint={`Your style, experience and what makes your work different. ${form.bio.length}/1000`}
          error={errors.bio}
        >
          <Textarea
            rows={6}
            maxLength={1000}
            value={form.bio}
            onChange={(e) => set("bio", e.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="District" hint="Where you're based." error={errors.district}>
            <Select value={form.district} onChange={(e) => set("district", e.target.value)}>
              <option value="">Choose a district</option>
              {Object.entries(choices.districts).map(([province, districts]) => (
                <optgroup key={province} label={`${province} Province`}>
                  {districts.map((district) => (
                    <option key={district}>{district}</option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="City or area" hint="For example: Lakeside" error={errors.city}>
            <Input
              maxLength={100}
              value={form.city}
              onChange={(e) => set("city", e.target.value)}
            />
          </Field>
        </div>
        <Field
          label="Website or social page"
          hint="Optional. For example naveensubedi.com.np or your Facebook page."
          error={errors.website}
        >
          <Input
            type="text"
            inputMode="url"
            autoComplete="url"
            placeholder="yourname.com"
            value={form.website}
            onChange={(e) => set("website", e.target.value)}
          />
        </Field>
        {profile.kind === "studio" && (
          <Field
            label="Office location"
            hint="Optional. Paste your Google Maps link, or type the address. Clients see a map on your profile."
            error={errors.map_location}
          >
            <Input
              maxLength={300}
              value={form.map_location}
              onChange={(e) => set("map_location", e.target.value)}
            />
          </Field>
        )}
        <Field
          label="Gear"
          hint="Cameras, lenses, drones and lights clients may ask about."
          error={errors.gear}
        >
          <Textarea
            maxLength={1000}
            rows={3}
            value={form.gear}
            onChange={(e) => set("gear", e.target.value)}
          />
        </Field>
      </Card>

      <Card className="space-y-6">
        <h2 className="type-h3">What you offer</h2>
        <fieldset>
          <legend className="type-body-sm mb-1 font-medium">Services</legend>
          <div className="flex flex-wrap gap-x-6">
            <Checkbox
              label="Photography"
              checked={form.offers_photo}
              onChange={(e) => set("offers_photo", e.target.checked)}
            />
            <Checkbox
              label="Videography"
              checked={form.offers_video}
              onChange={(e) => set("offers_video", e.target.checked)}
            />
            <Checkbox
              label="Content creation (influencer)"
              checked={form.offers_content}
              onChange={(e) => set("offers_content", e.target.checked)}
            />
            <Checkbox
              label="Photo or video editing"
              checked={form.offers_editing}
              onChange={(e) => set("offers_editing", e.target.checked)}
            />
            <Checkbox
              label="Drone (aerial photos and video)"
              checked={form.offers_drone}
              onChange={(e) => set("offers_drone", e.target.checked)}
            />
          </div>
          <p className="type-body-sm mt-1 text-muted">
            Choose at least one. Content creation means you shoot and post for a business on your
            own social pages.
          </p>
        </fieldset>
        <fieldset className="space-y-4">
          <legend className="type-body-sm mb-1 font-medium">Social pages</legend>
          <p className="type-body-sm text-muted">
            Optional. Clients hiring content creators and influencers look at these first.
          </p>
          <Field
            label="Instagram"
            hint="For example: instagram.com/yourname"
            error={errors.instagram_url}
          >
            <Input
              type="text"
              inputMode="url"
              value={form.instagram_url}
              onChange={(e) => set("instagram_url", e.target.value)}
            />
          </Field>
          <Field label="TikTok" hint="For example: tiktok.com/@yourname" error={errors.tiktok_url}>
            <Input
              type="text"
              inputMode="url"
              value={form.tiktok_url}
              onChange={(e) => set("tiktok_url", e.target.value)}
            />
          </Field>
          <Field
            label="YouTube"
            hint="For example: youtube.com/@yourname"
            error={errors.youtube_url}
          >
            <Input
              type="text"
              inputMode="url"
              value={form.youtube_url}
              onChange={(e) => set("youtube_url", e.target.value)}
            />
          </Field>
          {form.offers_content && (
            <fieldset>
              <legend className="type-body-sm mb-2 font-medium">What you make content about</legend>
              <div className="flex flex-wrap gap-2">
                {choices.niches.map((niche) => {
                  const on = form.content_niches.includes(niche.value);
                  return (
                    <button
                      type="button"
                      key={niche.value}
                      aria-pressed={on}
                      onClick={() =>
                        set(
                          "content_niches",
                          on
                            ? form.content_niches.filter((n) => n !== niche.value)
                            : [...form.content_niches, niche.value],
                        )
                      }
                      className={`type-body-sm min-h-9 rounded-full border px-3 ${
                        on
                          ? "border-brand bg-brand text-on-brand"
                          : "border-line-strong hover:bg-sunken"
                      }`}
                    >
                      {niche.label}
                    </button>
                  );
                })}
              </div>
              <p className="type-body-sm mt-1 text-muted">
                Businesses search by these, e.g. a restaurant looks for food creators.
              </p>
            </fieldset>
          )}
          <Field
            label="Followers on your biggest account"
            hint={
              form.offers_content
                ? "Instagram, TikTok or YouTube. Influencers need 5,000 or more to be listed. Shown as self-reported until PhotoSathi checks it."
                : "Optional. Shown as self-reported until PhotoSathi checks it."
            }
            error={errors.followers}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={form.followers}
              onChange={(e) => set("followers", e.target.value)}
            />
          </Field>
          <Field
            label="Average views per reel or video"
            hint="Optional. Businesses compare this; it's self-reported like followers."
            error={errors.avg_views}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={form.avg_views}
              onChange={(e) => set("avg_views", e.target.value)}
            />
          </Field>
          {form.offers_content && (
            <Checkbox
              label="My account is public, so businesses can see it"
              checked={form.account_public}
              onChange={(e) => set("account_public", e.target.checked)}
            />
          )}
        </fieldset>
        <fieldset>
          <legend className="type-body-sm mb-2 font-medium">Specialisations</legend>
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
                  className={`type-body-sm h-9 rounded-full border px-3 font-medium ${
                    on
                      ? "border-brand bg-brand-soft text-brand-text"
                      : "border-line-strong hover:border-brand"
                  }`}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
          {errors.specialisations && (
            <p className="type-body-sm mt-1 text-danger-text">{errors.specialisations}</p>
          )}
        </fieldset>
        <fieldset>
          <legend className="type-body-sm mb-1 font-medium">Languages you can work in</legend>
          <div className="grid grid-cols-2 sm:grid-cols-3">
            {choices.languages.map((language) => (
              <Checkbox
                key={language.value}
                label={language.label}
                checked={form.languages.includes(language.value)}
                onChange={() => set("languages", toggle(form.languages, language.value))}
              />
            ))}
          </div>
        </fieldset>
        <ErrorText message={errors.form ?? errors.languages} />
        <SuccessText message={message} />
        <Button type="submit" size="lg" loading={busy}>
          Save profile
        </Button>
      </Card>
    </form>
  );
}
