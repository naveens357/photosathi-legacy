/**
 * Creator profile: portfolio, services and prices, team (studios), about,
 * reviews, and the Book / Hire / Message / Report actions. Content
 * creators and editors (D-043) show their social pages and self-reported
 * followers; a hirer can send the request as part of a project (D-044),
 * and `?project=ID` opens the form with that project picked.
 */
import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, View } from "react-native";

import { SimilarCreators } from "@/components/Assistant";
import { Avatar } from "@/components/Avatar";
import { DatePicker } from "@/components/DatePicker";
import { type DayState, isoDay, MonthCalendar } from "@/components/MonthCalendar";
import { CompareButton, SaveButton } from "@/components/Shortlist";
import {
  Alert,
  Badge,
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  Loading,
  Price,
  Rating,
  Screen,
  SectionTitle,
  T,
} from "@/components/ui";
import { api, fieldErrors, mediaUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  formatCount,
  formatDate,
  formatNPR,
  PROJECT_ROLE_LABEL,
  TEAM_ROLE_LABEL, focusPosition } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import { MAX_BOOKING_DAYS, usePickedDates } from "@/lib/pickedDates";
import { radius, space, usePalette } from "@/lib/theme";
import type {
  Booking,
  Choices,
  Conversation,
  CreatorDetail,
  Paginated,
  Project,
  ProjectRole,
  Review,
} from "@/lib/types";
import { useApi } from "@/lib/useApi";

/**
 * Next months with taken days crossed out (D-037). D-068: people who can
 * hire tap free days (one or several) and press "Request booking" to open
 * the booking form with those days picked.
 */
function Availability({
  creatorId,
  canPick,
  formOpen,
  onRequest,
}: {
  creatorId: number;
  canPick: boolean;
  /** A booking form is already open; it shows the same picked days. */
  formOpen: boolean;
  onRequest: () => void;
}) {
  const { data } = useApi<{ unavailable: string[] }>(`/api/v1/creators/${creatorId}/availability/?days=120`);
  const [offset, setOffset] = useState(0);
  const [picked, setPicked, toggle] = usePickedDates(creatorId);
  if (!data) return <Loading label="Loading availability…" />;
  const taken = new Set(data.unavailable);
  const today = isoDay(new Date());
  const now = new Date();
  const full = picked.length >= MAX_BOOKING_DAYS;
  // Picks show only to people who can book; at the 14-day limit the other
  // days stop being tappable rather than ignoring taps.
  const stateOf = (iso: string): DayState =>
    canPick && picked.includes(iso)
      ? "selected"
      : taken.has(iso) || (canPick && (iso <= today || full))
        ? "unavailable"
        : "free";
  return (
    <Card>
      <MonthCalendar
        month={new Date(now.getFullYear(), now.getMonth() + offset, 1)}
        stateOf={stateOf}
        onPick={
          canPick
            ? (iso) => {
                if (!picked.includes(iso) && picked.length >= MAX_BOOKING_DAYS) return;
                toggle(iso);
              }
            : undefined
        }
      />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button title="Earlier" variant="secondary" icon="chevron-left" disabled={offset === 0} onPress={() => setOffset((o) => o - 1)} style={{ flex: 1 }} />
        <Button title="Later" variant="secondary" icon="chevron-right" disabled={offset >= 3} onPress={() => setOffset((o) => o + 1)} style={{ flex: 1 }} />
      </View>
      <T variant="small" tone="muted">
        {canPick
          ? picked.length
            ? `${picked.length} day${picked.length === 1 ? "" : "s"} picked. Crossed-out days are taken.`
            : "Tap a free day to book it, or several for a longer job. Crossed-out days are taken."
          : "Crossed-out days are already taken."}
      </T>
      {canPick && picked.length > 0 && !formOpen && (
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <Button title="Clear" variant="ghost" onPress={() => setPicked([])} />
          <Button title="Request booking" icon="calendar" onPress={onRequest} style={{ flex: 1 }} />
        </View>
      )}
    </Card>
  );
}

/**
 * The most likely job for this creator in a project, from what they offer
 * (D-043), so the role chips start on a sensible choice.
 */
function defaultRole(creator: CreatorDetail): ProjectRole {
  if (creator.offers_content) return "content";
  if (creator.offers_photo) return "photographer";
  if (creator.offers_video) return "videographer";
  if (creator.offers_editing) return "editor";
  return "other";
}

const ROLE_OPTIONS = (Object.keys(PROJECT_ROLE_LABEL) as ProjectRole[]).map((value) => ({
  value,
  label: PROJECT_ROLE_LABEL[value],
}));

/**
 * Booking (or freelance hiring) request form. A hirer can link the request
 * to one of their own open projects with a role (D-044); hiring into a
 * project is the normal booking request with two extra fields.
 */
function BookingForm({
  creator,
  asStudio,
  projectParam,
  onClose,
}: {
  creator: CreatorDetail;
  asStudio: boolean;
  /** Project id from the `?project=` link, picked on open. */
  projectParam?: string;
  onClose: () => void;
}) {
  const [packageId, setPackageId] = useState(String(creator.packages[0]?.id ?? ""));
  // D-068: one or several shoot days, shared with the profile calendar.
  const [dates, setDates, toggleDate] = usePickedDates(creator.id);
  const setDate = (iso: string) => setDates(iso ? [iso] : []);
  const [district, setDistrict] = useState(creator.district || "Kathmandu");
  const [location, setLocation] = useState("");
  const [details, setDetails] = useState("");
  const [offer, setOffer] = useState("");
  const [jobId, setJobId] = useState("");
  const [projectId, setProjectId] = useState(projectParam ?? "");
  const [role, setRole] = useState<ProjectRole>(defaultRole(creator));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // A studio can link the freelancer to one of its open client jobs (D-025).
  const jobs = useApi<Paginated<Booking>>(asStudio ? "/api/v1/bookings/" : null);
  const openJobs =
    jobs.data?.results.filter(
      (b) => b.my_role === "creator" && !b.hired_by_studio && ["requested", "countered", "confirmed"].includes(b.status),
    ) ?? [];
  const chosen = creator.packages.find((p) => String(p.id) === packageId);
  // Only the hirer's own open projects can take a new hire (D-044).
  const projects = useApi<Project[]>("/api/v1/projects/");
  const openProjects = projects.data?.filter((p) => p.my_role === "owner" && p.status === "open") ?? [];

  /**
   * Copy a project's place, and its date when no days are picked yet, into
   * the form. Days picked on the calendar are kept (D-068).
   */
  function applyProject(project: Project) {
    if (project.shoot_date && dates.length === 0) setDate(project.shoot_date);
    if (project.district) setDistrict(project.district);
    if (project.location) setLocation(project.location);
  }

  // A project picked from the link is copied in once its data arrives. In
  // an effect, because the picked days live in a store shared with other
  // components, which must not change while React is rendering.
  const linkApplied = useRef(false);
  const linked = openProjects.find((p) => String(p.id) === projectParam);
  useEffect(() => {
    if (linkApplied.current || !linked) return;
    linkApplied.current = true;
    applyProject(linked);
    // Once per opened form; applyProject reads the latest state anyway.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked?.id]);
  // Only send a project the hirer still owns and is open: a stale
  // `?project=` link (closed, or someone else's) would otherwise fail with
  // an error under chips that aren't shown.
  const projectChoice = openProjects.some((p) => String(p.id) === projectId) ? projectId : "";

  async function send() {
    setBusy(true);
    setErrors({});
    try {
      const booking = await api<Booking>("/api/v1/bookings/", {
        method: "POST",
        body: {
          creator: creator.id,
          package: packageId ? Number(packageId) : null,
          for_booking: jobId ? Number(jobId) : null,
          event_dates: dates,
          event_district: district,
          event_location: location,
          details,
          ...(offer ? { offered_price_npr: Number(offer) } : {}),
          ...(projectChoice ? { project: Number(projectChoice), project_role: role } : {}),
        },
      });
      // Back to the project when hiring into one, so the next hire is a tap away.
      setDates([]); // Sent: the calendar shouldn't still show them picked.
      router.replace(projectChoice ? `/projects/${projectChoice}` : `/booking/${booking.id}`);
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <T variant="h3">{asStudio ? "Hire as freelancer" : "Request a booking"}</T>
      {asStudio && openJobs.length > 0 && (
        <>
          <T variant="small" bold>
            For which client job? (optional)
          </T>
          <Chips
            options={[
              { value: "", label: "Not linked" },
              ...openJobs.map((j) => ({ value: String(j.id), label: `${j.client_name}, ${formatDays(j.event_dates, j.event_date)}` })),
            ]}
            value={jobId}
            onChange={(value) => {
              setJobId(value);
              const job = openJobs.find((j) => String(j.id) === value);
              if (job) {
                // D-068: the freelancer works every day of the client job.
                setDates(job.event_dates?.length ? job.event_dates : [job.event_date]);
                setDistrict(job.event_district);
                setLocation(job.event_location);
              }
            }}
          />
        </>
      )}
      {openProjects.length > 0 && (
        <>
          <T variant="small" bold>
            For a project (optional)
          </T>
          <Chips
            options={[
              { value: "", label: "No project" },
              ...openProjects.map((p) => ({ value: String(p.id), label: p.title })),
            ]}
            value={projectChoice}
            onChange={(value) => {
              setProjectId(value);
              const project = openProjects.find((p) => String(p.id) === value);
              if (project) applyProject(project);
            }}
          />
          <ErrorText message={errors.project} />
          {projectChoice ? (
            <>
              <T variant="small" bold>
                Their role in the project
              </T>
              <Chips options={ROLE_OPTIONS} value={role} onChange={setRole} />
              <ErrorText message={errors.project_role} />
            </>
          ) : null}
        </>
      )}
      <T variant="small" bold>
        Package
      </T>
      <Chips
        options={[
          ...creator.packages.map((p) => ({ value: String(p.id), label: `${p.title} · ${formatNPR(p.price_npr)}` })),
          { value: "", label: "Custom request" },
        ]}
        value={packageId}
        onChange={setPackageId}
      />
      <T variant="small" bold>
        Shoot days
      </T>
      <DatePicker
        creatorId={creator.id}
        value={dates}
        onToggle={toggleDate}
        onClear={() => setDates([])}
        max={MAX_BOOKING_DAYS}
      />
      <ErrorText message={errors.event_dates ?? errors.event_date} />
      <Field label="District" hint="One of Nepal's 77 districts, e.g. Kaski" value={district} onChangeText={setDistrict} error={errors.event_district} />
      <Field label="Venue or address" value={location} onChangeText={setLocation} error={errors.event_location} />
      <Field label="Details" multiline value={details} onChangeText={setDetails} hint="Event type, hours, number of guests." />
      <Field
        label="Your offer in NPR"
        keyboardType="number-pad"
        value={offer}
        onChangeText={setOffer}
        hint={chosen ? `Leave empty to offer ${formatNPR(chosen.price_npr)}.` : "Required for a custom request."}
        error={errors.offered_price_npr}
      />
      <ErrorText message={errors.form ?? errors.creator ?? errors.for_booking ?? errors.package} />
      <Button title={asStudio ? "Send freelance request" : "Send booking request"} onPress={send} loading={busy} />
      <Button title="Cancel" variant="ghost" onPress={onClose} />
      <T variant="small" tone="muted">
        Free to send. Nothing is confirmed until the creator accepts.
      </T>
    </Card>
  );
}

/** The reviewed creator's public answer to one review (D-062). */
function ReplyEditor({ review, onSaved }: { review: Review; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(review.reply);
  const [error, setError] = useState<string | null>(null);
  if (!open) {
    return (
      <Button
        title={review.reply ? "Edit your reply" : "Reply publicly"}
        variant="ghost"
        icon="corner-down-right"
        onPress={() => setOpen(true)}
      />
    );
  }
  return (
    <View style={{ gap: space.sm }}>
      <Field
        label="Your reply"
        hint="Everyone can read it. Leave empty to remove it."
        multiline
        maxLength={1000}
        value={text}
        onChangeText={setText}
        error={error}
      />
      <Button
        title="Save reply"
        onPress={async () => {
          try {
            await api(`/api/v1/reviews/${review.id}/reply/`, { method: "POST", body: { reply: text } });
            setOpen(false);
            onSaved();
          } catch (err) {
            setError(fieldErrors(err).reply ?? "We couldn't save your reply.");
          }
        }}
      />
    </View>
  );
}

export default function CreatorScreen() {
  const { id, project } = useLocalSearchParams<{ id: string; project?: string }>();
  const { user } = useAuth();
  const c = usePalette();
  const { data: creator, loading, error } = useApi<CreatorDetail>(`/api/v1/creators/${id}/`);
  const reviews = useApi<Paginated<Review>>(`/api/v1/creators/${id}/reviews/`);
  // Opened from "Hire for this project": show the form straight away.
  // Where the booking form is open: under the buttons, or (D-068) under
  // the calendar after picking days there; null when closed.
  const [booking, setBooking] = useState<"top" | "calendar" | null>(project ? "top" : null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // The creator looking at their own profile can reply to reviews (D-062).
  const me = useApi<{ id: number }>(user?.role === "creator" ? "/api/v1/creators/me/" : null);
  const isOwnProfile = me.data?.id === Number(id);
  const choices = useApi<Choices>("/api/v1/choices/");
  const nicheLabel = Object.fromEntries((choices.data?.niches ?? []).map((n) => [n.value, n.label]));

  if (loading && !creator) return <Loading />;
  if (!creator) return <Screen><ErrorText message={error ?? "Creator not found."} /></Screen>;

  const isStudio = user?.role === "creator" && user.creator_kind === "studio";
  const canHire = user?.role === "client" || isStudio;
  const photos = creator.albums.flatMap((album) => album.photos);
  const videos = creator.albums.flatMap((album) => album.videos);

  async function message() {
    setActionError(null);
    try {
      const conversation = await api<Conversation>("/api/v1/conversations/", { method: "POST", body: { creator: creator!.id } });
      router.push(`/chat/${conversation.id}`);
    } catch (err) {
      setActionError(fieldErrors(err).form ?? "We couldn't open the chat.");
    }
  }

  async function report() {
    try {
      await api("/api/v1/reports/", { method: "POST", body: { creator: creator!.id, reason: "other", details: "Reported from the mobile app" } });
      setNotice("Thanks. A PhotoSathi admin will look at this profile.");
    } catch (err) {
      setActionError(fieldErrors(err).form ?? "We couldn't send the report.");
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: creator.display_name }} />
      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Avatar name={creator.display_name} src={creator.avatar} size={56} />
          <T variant="h1" style={{ flex: 1 }}>
            {creator.display_name}
          </T>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {creator.kind === "studio" && <Badge label="Studio" tone="brand" icon="home" />}
          {creator.is_verified && <Badge label="Verified" tone="info" icon="check-circle" />}
          {creator.offers_photo && <Badge label="Photography" />}
          {creator.offers_video && <Badge label="Videography" />}
          {creator.offers_content && <Badge label="Content creation" icon="instagram" />}
          {creator.offers_editing && <Badge label="Editing" icon="scissors" />}
          {creator.offers_drone && <Badge label="Drone" icon="navigation" />}
        </View>
        <T tone="muted">{[creator.city, creator.district].filter(Boolean).join(", ") || "Nepal"}</T>
        <Rating rating={creator.average_rating} count={creator.review_count} />
        {creator.followers !== null && (
          // The number is the creator's own; PhotoSathi can't check it (D-043).
          <T variant="small" tone="muted">
            {formatCount(creator.followers)} followers{" "}
            {creator.followers_checked ? "(checked by PhotoSathi)" : "(self-reported)"}
          </T>
        )}
        {creator.avg_views !== null && (
          <T variant="small" tone="muted">
            {formatCount(creator.avg_views)} average views {creator.followers_checked ? "(checked)" : "(self-reported)"}
          </T>
        )}

        {creator.studios.length > 0 && (
          <T variant="small" tone="muted">
            Works with {creator.studios.map((s) => s.name).join(", ")}
          </T>
        )}
      </View>

      <Card>
        <T variant="small" tone="muted">
          Packages start at
        </T>
        <Price amount={creator.starting_price_npr} />
        {notice && <Alert tone="success">{notice}</Alert>}
        <ErrorText message={actionError} />
        {!user && <Button title="Log in to book or message" onPress={() => router.push("/sign-in")} />}
        {user && canHire && !booking && (
          <>
            <Button title={isStudio ? "Hire as freelancer" : "Request a booking"} icon="calendar" onPress={() => setBooking("top")} />
            <Button title="Message" icon="message-square" variant="secondary" onPress={message} />
          </>
        )}
        {user && !canHire && (
          <T variant="small" tone="muted">
            Client and studio accounts can book and message creators.
          </T>
        )}
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <SaveButton creatorId={creator.id} name={creator.display_name} full />
          </View>
          <View style={{ flex: 1 }}>
            <CompareButton pick={{ id: creator.id, name: creator.display_name }} full />
          </View>
        </View>
      </Card>
      {booking === "top" && user && canHire && (
        <BookingForm creator={creator} asStudio={isStudio} projectParam={project} onClose={() => setBooking(null)} />
      )}

      <SectionTitle title="Availability" />
      <Availability
        creatorId={creator.id}
        canPick={Boolean(user && canHire) && !isOwnProfile}
        formOpen={booking !== null}
        onRequest={() => setBooking("calendar")}
      />
      {booking === "calendar" && user && canHire && (
        <BookingForm creator={creator} asStudio={isStudio} projectParam={project} onClose={() => setBooking(null)} />
      )}

      <SectionTitle title="Portfolio" />
      {photos.length === 0 ? (
        <T tone="muted">No portfolio photos yet.</T>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          {photos.slice(0, 18).map((photo) => (
            <Pressable
              key={photo.id}
              onPress={() => Linking.openURL(mediaUrl(photo.image) ?? "")}
              accessibilityLabel={photo.caption || "Open portfolio photo"}
              style={{ width: "32%", aspectRatio: 1, borderRadius: radius.sm, overflow: "hidden", backgroundColor: c.sunken }}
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
      )}
      {videos.map((video) => (
        <Button key={video.id} title={`Watch: ${video.title || "portfolio video"}`} icon="play-circle" variant="secondary" onPress={() => Linking.openURL(video.url)} />
      ))}

      {creator.kind === "studio" && (
        <>
          <SectionTitle title="The team" />
          {creator.team.length === 0 ? (
            <T tone="muted">The studio hasn&apos;t listed its team yet.</T>
          ) : (
            creator.team.map((member) => (
              <Pressable
                key={member.id}
                onPress={() =>
                  member.creator ? router.push(`/creator/${member.creator}`) : member.link && Linking.openURL(member.link)
                }
              >
                <Card style={{ flexDirection: "row", alignItems: "center" }}>
                  <View style={{ flex: 1 }}>
                    <T bold>{member.display_name}</T>
                    <T variant="small" tone="muted">
                      {TEAM_ROLE_LABEL[member.role]}
                      {!member.on_photosathi && " · not on PhotoSathi"}
                    </T>
                  </View>
                  <Feather name="chevron-right" size={18} color={c.muted} />
                </Card>
              </Pressable>
            ))
          )}
        </>
      )}

      <SectionTitle title="Services and prices" />
      {creator.packages.length === 0 ? (
        <T tone="muted">No packages yet. Send a message to ask for a quote.</T>
      ) : (
        creator.packages.map((pkg) => (
          <Card key={pkg.id}>
            <T variant="h3">{pkg.title}</T>
            {pkg.description ? <T tone="muted">{pkg.description}</T> : null}
            <Price amount={pkg.price_npr} rate={pkg.rate_type} />
            <T variant="small" tone="muted">
              Cancellation: {pkg.cancellation_text}
            </T>
          </Card>
        ))
      )}

      {/* D-070: influencer niches and a studio's office. */}
      {creator.content_niches.length > 0 && (
        <>
          <SectionTitle title="Makes content about" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {creator.content_niches.map((niche) => (
              <Badge key={niche} label={nicheLabel[niche] ?? niche} />
            ))}
          </View>
        </>
      )}
      {creator.map_link ? (
        <>
          <SectionTitle title={creator.kind === "studio" ? "Where to find the studio" : "Location"} />
          {!creator.map_location.startsWith("http") ? <T tone="muted">{creator.map_location}</T> : null}
          <Button title="Open in Google Maps" variant="secondary" icon="map-pin" onPress={() => Linking.openURL(creator.map_link!)} />
        </>
      ) : null}

      <SectionTitle title="About" />
      <T>{creator.bio || "No introduction yet."}</T>
      {creator.gear ? <T tone="muted">Gear: {creator.gear}</T> : null}
      {creator.website ? <Button title="Website" variant="ghost" icon="globe" onPress={() => Linking.openURL(creator.website)} /> : null}
      {/* Social pages (D-043); the API already checked each one links to its site. */}
      {creator.instagram_url ? (
        <Button title="Instagram" variant="ghost" icon="instagram" onPress={() => Linking.openURL(creator.instagram_url)} />
      ) : null}
      {creator.tiktok_url ? (
        <Button title="TikTok" variant="ghost" icon="music" onPress={() => Linking.openURL(creator.tiktok_url)} />
      ) : null}
      {creator.youtube_url ? (
        <Button title="YouTube" variant="ghost" icon="youtube" onPress={() => Linking.openURL(creator.youtube_url)} />
      ) : null}

      <SectionTitle title="Reviews" />
      <T variant="small" tone="muted">
        Only clients who completed a booking can review.
      </T>
      {Object.values(creator.rating_breakdown).some((v) => v !== null) && (
        <T variant="small">
          {(
            [
              ["quality", "Quality"],
              ["communication", "Communication"],
              ["punctuality", "On time"],
            ] as const
          )
            .filter(([key]) => creator.rating_breakdown[key] !== null)
            .map(([key, label]) => `${label} ${creator.rating_breakdown[key]?.toFixed(1)}`)
            .join(" · ")}
        </T>
      )}
      {(reviews.data?.results ?? []).length === 0 ? (
        <T tone="muted">No reviews yet.</T>
      ) : (
        reviews.data!.results.map((review) => (
          <Card key={review.id}>
            <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
              <Badge label={`${review.rating} / 5`} tone="warning" icon="star" />
              <T variant="small" bold>
                {review.client_name}
              </T>
            </View>
            <T>{review.comment}</T>
            {review.reply ? (
              <View style={{ borderLeftWidth: 2, borderLeftColor: c.line, paddingLeft: space.md, gap: 2 }}>
                <T variant="small" bold>
                  Reply from {creator.display_name}
                </T>
                <T>{review.reply}</T>
              </View>
            ) : null}
            <T variant="small" tone="muted">
              {review.package_title ?? "Custom booking"} · shoot on {formatDate(review.event_date)}
            </T>
            {isOwnProfile && <ReplyEditor review={review} onSaved={reviews.reload} />}
          </Card>
        ))
      )}
      {/* D-077: other creators with the same shoot types, place and price. */}
      <SimilarCreators creatorId={creator.id} />
      {user && <Button title="Report this profile" variant="ghost" icon="flag" onPress={report} />}
    </Screen>
  );
}
