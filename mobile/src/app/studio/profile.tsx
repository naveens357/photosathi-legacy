/**
 * Edit the creator or studio profile (README §3 MVP item 2; D-015, D-025).
 * Content creators and editors (D-043) also set their social pages and a
 * self-reported follower count here.
 */
import { useEffect, useState } from "react";

import { Toggles } from "@/components/Toggles";
import { Alert, Button, ErrorText, Field, Loading, Screen, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import type { Category, Choices, CreatorProfile } from "@/lib/types";

export default function EditProfile() {
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [form, setForm] = useState<Partial<CreatorProfile>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      api<CreatorProfile>("/api/v1/creators/me/"),
      api<Category[]>("/api/v1/categories/"),
      api<Choices>("/api/v1/choices/"),
    ])
      .then(([me, cats, lists]) => {
        setProfile(me);
        setForm(me);
        setCategories(cats);
        setChoices(lists);
      })
      .catch(() => setErrors({ form: "We couldn't load your profile." }));
  }, []);

  if (!profile || !choices) {
    return errors.form ? (
      <Screen>
        <ErrorText message={errors.form} />
      </Screen>
    ) : (
      <Loading />
    );
  }

  const set = (patch: Partial<CreatorProfile>) => {
    setSaved(false);
    setForm((current) => ({ ...current, ...patch }));
  };

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      const body = {
        business_name: form.business_name,
        website: form.website,
        bio: form.bio,
        district: form.district,
        city: form.city,
        gear: form.gear,
        offers_photo: form.offers_photo,
        offers_video: form.offers_video,
        offers_content: form.offers_content,
        offers_editing: form.offers_editing,
        offers_drone: form.offers_drone,
        avg_views: form.avg_views ?? null,
        account_public: form.account_public,
        instagram_url: form.instagram_url,
        tiktok_url: form.tiktok_url,
        youtube_url: form.youtube_url,
        followers: form.followers ?? null,
        specialisations: form.specialisations,
        languages: form.languages,
        content_niches: form.content_niches,
        map_location: form.map_location,
      };
      setProfile(await api<CreatorProfile>("/api/v1/creators/me/", { method: "PATCH", body }));
      setSaved(true);
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      {profile.kind === "studio" && (
        <Field
          label="Studio name"
          value={form.business_name ?? ""}
          onChangeText={(v) => set({ business_name: v })}
          error={errors.business_name}
        />
      )}
      <Field
        label="Bio"
        multiline
        hint={`Your style and experience. ${(form.bio ?? "").length}/1000`}
        maxLength={1000}
        value={form.bio ?? ""}
        onChangeText={(v) => set({ bio: v })}
        error={errors.bio}
      />
      <Field
        label="District"
        hint="One of Nepal's 77 districts, e.g. Lalitpur"
        value={form.district ?? ""}
        onChangeText={(v) => set({ district: v })}
        error={errors.district}
      />
      <Field label="City or area" value={form.city ?? ""} onChangeText={(v) => set({ city: v })} />
      <Field label="Gear" multiline value={form.gear ?? ""} onChangeText={(v) => set({ gear: v })} />
      <Field
        label="Website or social page"
        hint="For example naveensubedi.com.np. https:// is added for you."
        autoCapitalize="none"
        keyboardType="url"
        value={form.website ?? ""}
        onChangeText={(v) => set({ website: v })}
        error={errors.website}
      />
      {profile.kind === "studio" ? (
        <Field
          label="Office location"
          hint="Optional. Paste your Google Maps link, or type the address."
          value={form.map_location ?? ""}
          onChangeText={(v) => set({ map_location: v })}
          error={errors.map_location}
        />
      ) : null}
      <T variant="small" bold>
        Services
      </T>
      <Toggles
        options={[
          { value: "photo", label: "Photography" },
          { value: "video", label: "Videography" },
          { value: "content", label: "Content creation / influencer" },
          { value: "editing", label: "Photo & video editing" },
          { value: "drone", label: "Drone (aerial)" },
        ]}
        selected={
          [
            form.offers_photo && "photo",
            form.offers_video && "video",
            form.offers_content && "content",
            form.offers_editing && "editing",
            form.offers_drone && "drone",
          ].filter(Boolean) as string[]
        }
        onChange={(values) =>
          set({
            offers_photo: values.includes("photo"),
            offers_video: values.includes("video"),
            offers_content: values.includes("content"),
            offers_editing: values.includes("editing"),
            offers_drone: values.includes("drone"),
          })
        }
      />
      <T variant="small" tone="muted">
        Pick at least one. Content creation means you shoot and post content for a business.
      </T>
      <Field
        label="Instagram"
        hint="Your profile link, e.g. https://instagram.com/yourname"
        autoCapitalize="none"
        keyboardType="url"
        value={form.instagram_url ?? ""}
        onChangeText={(v) => set({ instagram_url: v })}
        error={errors.instagram_url}
      />
      <Field
        label="TikTok"
        hint="e.g. https://www.tiktok.com/@yourname"
        autoCapitalize="none"
        keyboardType="url"
        value={form.tiktok_url ?? ""}
        onChangeText={(v) => set({ tiktok_url: v })}
        error={errors.tiktok_url}
      />
      <Field
        label="YouTube"
        hint="e.g. https://www.youtube.com/@yourname"
        autoCapitalize="none"
        keyboardType="url"
        value={form.youtube_url ?? ""}
        onChangeText={(v) => set({ youtube_url: v })}
        error={errors.youtube_url}
      />
      {form.offers_content ? (
        <>
          <T variant="small" bold>
            What you make content about
          </T>
          <Toggles
            options={choices.niches}
            selected={form.content_niches ?? []}
            onChange={(values) => set({ content_niches: values })}
          />
        </>
      ) : null}
      <Field
        label="Followers on your biggest account"
        hint={
          form.offers_content
            ? "Instagram, TikTok or YouTube. Influencers need 5,000 or more to be listed. Self-reported until PhotoSathi checks it."
            : "Optional. Self-reported until PhotoSathi checks it."
        }
        keyboardType="number-pad"
        value={form.followers === null || form.followers === undefined ? "" : String(form.followers)}
        onChangeText={(v) => {
          // Digits only; an empty box means "not shown" (null).
          const digits = v.replace(/[^0-9]/g, "");
          set({ followers: digits ? Number(digits) : null });
        }}
        error={errors.followers}
      />
      <Field
        label="Average views per reel or video"
        hint="Optional, self-reported like followers."
        keyboardType="number-pad"
        value={form.avg_views === null || form.avg_views === undefined ? "" : String(form.avg_views)}
        onChangeText={(v) => {
          const digits = v.replace(/[^0-9]/g, "");
          set({ avg_views: digits ? Number(digits) : null });
        }}
        error={errors.avg_views}
      />
      {form.offers_content ? (
        <Toggles
          options={[{ value: "public", label: "My account is public" }]}
          selected={form.account_public ? ["public"] : []}
          onChange={(values) => set({ account_public: values.includes("public") })}
        />
      ) : null}
      <T variant="small" bold>
        Specialisations
      </T>
      <Toggles
        options={categories.map((cat) => ({ value: cat.slug, label: cat.name }))}
        selected={form.specialisations ?? []}
        onChange={(values) => set({ specialisations: values })}
      />
      <T variant="small" bold>
        Languages
      </T>
      <Toggles
        options={choices.languages}
        selected={form.languages ?? []}
        onChange={(values) => set({ languages: values })}
      />
      <ErrorText message={errors.form ?? errors.non_field_errors} />
      {saved && <Alert tone="success">Profile saved. Clients see the changes straight away.</Alert>}
      <Button title="Save profile" onPress={save} loading={busy} />
    </Screen>
  );
}
