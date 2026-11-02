/**
 * One booking (D-018, D-026): what the status means, the buttons the API
 * allows, counter/delivery forms, payment records, deliverables, the
 * studio's crew, and the review form after completion (D-009). A hire
 * made for a project (D-044) links back to that project.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert as NativeAlert, Linking, Platform, Pressable, View } from "react-native";

import { BookingTimeline } from "@/components/BookingTimeline";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Alert,
  Badge,
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  Loading,
  Screen,
  SectionTitle,
  T,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { formatDate, formatNPR, PAYMENT_METHOD_LABEL, PROJECT_ROLE_LABEL, todayISO } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import { space } from "@/lib/theme";
import type { Booking, Conversation, Deliverable, MoneyTotals, Payment, PaymentMethod } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/** Actions that need a second "are you sure" with the impact explained. */
const CONFIRM: Record<string, string> = {
  cancel: "The other person is told straight away and the booking can't be reopened.",
  decline: "The client is told you can't take this booking.",
  decline_counter: "The booking ends. You can send a new request later.",
};

function confirm(title: string, body: string): Promise<boolean> {
  // React Native's Alert does nothing in the web preview; use the browser's.
  if (Platform.OS === "web") return Promise.resolve(window.confirm(`${title}? ${body}`));
  return new Promise((resolve) =>
    NativeAlert.alert(title, body, [
      { text: "Go back", style: "cancel", onPress: () => resolve(false) },
      { text: title, style: "destructive", onPress: () => resolve(true) },
    ]),
  );
}

function Actions({ booking, onChange }: { booking: Booking; onChange: (b: Booking) => void }) {
  const [form, setForm] = useState<"counter" | "deliver" | null>(null);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function run(action: string, body: object = {}) {
    if (CONFIRM[action] && !(await confirm(action === "cancel" ? "Cancel booking" : "Decline", CONFIRM[action]))) return;
    setBusy(action);
    setErrors({});
    try {
      onChange(await api<Booking>(`/api/v1/bookings/${booking.id}/${action}/`, { method: "POST", body }));
      setForm(null);
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(null);
    }
  }

  if (booking.actions.length === 0) return null;
  return (
    <Card>
      <T variant="h3">Your next step</T>
      {!form &&
        booking.actions.map((action) => (
          <Button
            key={action.action}
            title={action.label}
            loading={busy === action.action}
            variant={CONFIRM[action.action] ? "danger" : "primary"}
            onPress={() =>
              action.action === "counter" || action.action === "deliver"
                ? setForm(action.action)
                : run(action.action)
            }
          />
        ))}
      {form === "counter" && (
        <>
          <Field label="Your price in NPR" keyboardType="number-pad" value={price} onChangeText={setPrice} error={errors.counter_price_npr} />
          <Field label="Why this price?" value={note} onChangeText={setNote} />
          <Button title="Send counter-offer" loading={busy === "counter"} onPress={() => run("counter", { counter_price_npr: Number(price), counter_note: note })} />
          <Button title="Back" variant="ghost" onPress={() => setForm(null)} />
        </>
      )}
      {form === "deliver" && (
        <>
          <Field
            label="Link to the finished files"
            hint="Google Drive, Dropbox or OneDrive folder (https://)."
            autoCapitalize="none"
            keyboardType="url"
            value={link}
            onChangeText={setLink}
            error={errors.delivery_link}
          />
          <Field label="Note to the client" value={note} onChangeText={setNote} />
          <Button title="Deliver work" loading={busy === "deliver"} onPress={() => run("deliver", { delivery_link: link, delivery_note: note })} />
          <Button title="Back" variant="ghost" onPress={() => setForm(null)} />
        </>
      )}
      <ErrorText message={errors.form ?? errors.status} />
    </Card>
  );
}

const METHODS = Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => ({ value: value as PaymentMethod, label }));

function Payments({ booking, onChange }: { booking: Booking; onChange: () => void }) {
  const { data, reload } = useApi<{ totals: MoneyTotals; payments: Payment[] }>(`/api/v1/bookings/${booking.id}/payments/`);
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("esewa");
  const [paidOn, setPaidOn] = useState(todayISO());
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!["confirmed", "delivered", "completed"].includes(booking.status)) return null;

  async function call(path: string, method_: string, body?: object) {
    setErrors({});
    try {
      await api(path, { method: method_, body });
      setAdding(false);
      setAmount("");
      setNote("");
      await reload();
      onChange();
    } catch (err) {
      setErrors(fieldErrors(err));
    }
  }

  return (
    <Card>
      <SectionTitle title="Payments" right={!adding ? <Button title="Record" variant="secondary" icon="plus" onPress={() => setAdding(true)} /> : undefined} />
      <T variant="small" tone="muted">
        A shared record: payments happen outside PhotoSathi. The other side confirms what you record.
      </T>
      {data && (
        <T bold>
          Paid {formatNPR(data.totals.paid)} of {formatNPR(data.totals.agreed)} · left {formatNPR(data.totals.balance)}
        </T>
      )}
      {adding && (
        <>
          <Field label="Amount in NPR" keyboardType="number-pad" value={amount} onChangeText={setAmount} error={errors.amount_npr} />
          <Chips options={METHODS} value={method} onChange={setMethod} />
          <Field label="Date paid" hint="YYYY-MM-DD" value={paidOn} onChangeText={setPaidOn} error={errors.paid_on} />
          <Field label="Note" value={note} onChangeText={setNote} hint="e.g. advance, or the eSewa transaction ID" />
          <Button
            title="Save payment"
            onPress={() => call(`/api/v1/bookings/${booking.id}/payments/`, "POST", { amount_npr: Number(amount), method, paid_on: paidOn, note })}
          />
          <Button title="Cancel" variant="ghost" onPress={() => setAdding(false)} />
        </>
      )}
      <ErrorText message={errors.form ?? errors.status} />
      {data?.payments.map((payment) => (
        <View key={payment.id} style={{ gap: 4, paddingVertical: space.sm }}>
          <T bold>
            {formatNPR(payment.amount_npr)} · {PAYMENT_METHOD_LABEL[payment.method]} · {formatDate(payment.paid_on)}
          </T>
          <T variant="small" tone="muted">
            Recorded by {payment.recorded_by_me ? "you" : payment.recorded_by_name}
            {payment.note ? ` · ${payment.note}` : ""}
          </T>
          <Badge label={payment.confirmed ? "Confirmed" : "Waiting for confirmation"} tone={payment.confirmed ? "success" : "warning"} />
          {!payment.confirmed && !payment.recorded_by_me && (
            <Button title="Confirm received" onPress={() => call(`/api/v1/payments/${payment.id}/confirm/`, "POST")} />
          )}
          {!payment.confirmed && payment.recorded_by_me && (
            <Button title="Remove" variant="ghost" onPress={() => call(`/api/v1/payments/${payment.id}/`, "DELETE")} />
          )}
        </View>
      ))}
    </Card>
  );
}

const MOVE_LABEL: Record<string, string> = {
  in_progress: "Start work",
  in_review: "Send for review",
  todo: "Back to to-do",
  approved: "Approve",
};

function Deliverables({ booking }: { booking: Booking }) {
  const { data, reload } = useApi<Deliverable[]>(`/api/v1/bookings/${booking.id}/deliverables/`);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [feedback, setFeedback] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const isProvider = booking.my_role === "creator";
  const canEdit = ["confirmed", "delivered"].includes(booking.status);

  if (!["confirmed", "delivered", "completed"].includes(booking.status)) return null;

  async function call(path: string, body?: object, method = "POST") {
    setError(null);
    try {
      await api(path, { method, body });
      await reload();
    } catch (err) {
      const e = fieldErrors(err);
      setError(e.feedback ?? e.title ?? e.status ?? e.form ?? "That didn't work.");
    }
  }

  const items = data ?? [];
  const approved = items.filter((i) => i.status === "approved").length;
  return (
    <Card>
      <SectionTitle title="Deliverables" />
      <T variant="small" tone="muted">
        {items.length ? `${approved} of ${items.length} approved` : "Nothing listed yet."}
      </T>
      {items.map((item) => (
        <View key={item.id} style={{ gap: 6, paddingVertical: space.sm }}>
          <T bold>{item.title}</T>
          <T variant="small" tone="muted">
            {item.due_date ? `Due ${formatDate(item.due_date)}` : "No due date"}
            {item.assigned_name ? ` · ${item.assigned_name}` : ""}
          </T>
          <Badge label={item.status_label} tone={item.status === "approved" ? "success" : item.status === "changes" ? "warning" : "neutral"} />
          {item.status === "changes" && item.feedback ? <Alert tone="warning">Changes requested: {item.feedback}</Alert> : null}
          {item.moves
            .filter((m) => m.status !== "changes")
            .map((m) => (
              <Button key={m.status} title={MOVE_LABEL[m.status] ?? m.label} variant="secondary" onPress={() => call(`/api/v1/deliverables/${item.id}/move/`, { status: m.status })} />
            ))}
          {item.moves.some((m) => m.status === "changes") && (
            <>
              <Field label="What needs to change?" value={feedback[item.id] ?? ""} onChangeText={(text) => setFeedback({ ...feedback, [item.id]: text })} />
              <Button title="Ask for changes" variant="secondary" onPress={() => call(`/api/v1/deliverables/${item.id}/move/`, { status: "changes", feedback: feedback[item.id] ?? "" })} />
            </>
          )}
        </View>
      ))}
      {isProvider && canEdit && (
        <>
          <Field label="Add a deliverable" placeholder="e.g. 400 edited photos" value={title} onChangeText={setTitle} />
          <Field label="Due date (optional)" hint="YYYY-MM-DD" value={due} onChangeText={setDue} />
          <Button
            title="Add"
            icon="plus"
            variant="secondary"
            disabled={!title}
            onPress={async () => {
              await call(`/api/v1/bookings/${booking.id}/deliverables/`, { title, due_date: due || null });
              setTitle("");
              setDue("");
            }}
          />
        </>
      )}
      <ErrorText message={error} />
    </Card>
  );
}

function ReviewForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Optional part ratings (D-062); "" = not rated.
  const [parts, setParts] = useState({ quality: "", communication: "", punctuality: "" });
  const partOptions = [{ value: "", label: "Skip" }, ...["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: `${v} ★` }))];
  return (
    <Card>
      <T variant="h3">Review {booking.creator_name}</T>
      <Chips options={["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: `${v} ★` }))} value={rating} onChange={setRating} />
      {(
        [
          ["quality", "Quality of work (optional)"],
          ["communication", "Communication (optional)"],
          ["punctuality", "On time (optional)"],
        ] as const
      ).map(([key, label]) => (
        <View key={key} style={{ gap: space.xs }}>
          <T variant="small" bold>
            {label}
          </T>
          <Chips options={partOptions} value={parts[key]} onChange={(value) => setParts({ ...parts, [key]: value })} />
        </View>
      ))}
      <Field
        label="Why this rating?"
        multiline
        hint={`At least 30 characters (${comment.trim().length}/30).`}
        value={comment}
        onChangeText={setComment}
        error={errors.comment}
      />
      <ErrorText message={errors.form} />
      <Button
        title="Post review"
        disabled={comment.trim().length < 30}
        onPress={async () => {
          try {
            await api(`/api/v1/bookings/${booking.id}/review/`, { method: "POST", body: {
                rating: Number(rating),
                comment,
                ...Object.fromEntries(
                  Object.entries(parts)
                    .filter(([, value]) => value)
                    .map(([key, value]) => [key, Number(value)]),
                ),
              },
            });
            onDone();
          } catch (err) {
            setErrors(fieldErrors(err));
          }
        }}
      />
    </Card>
  );
}

const REPORT_REASONS = [
  { value: "no_show", label: "No-show or not delivered" },
  { value: "scam", label: "Payment problem" },
  { value: "harassment", label: "Abuse" },
  { value: "other", label: "Something else" },
];

/** "Report a problem with this booking" (D-062): goes to the admins. */
function ReportProblem({ bookingId }: { bookingId: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("no_show");
  const [details, setDetails] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (done) {
    return <Alert tone="success">Thanks. A PhotoSathi admin will look at this report.</Alert>;
  }
  if (!open) {
    return <Button title="Report a problem with this booking" variant="ghost" icon="flag" onPress={() => setOpen(true)} />;
  }
  return (
    <Card>
      <T variant="h3">Report a problem</T>
      <Chips options={REPORT_REASONS} value={reason} onChange={setReason} />
      <Field label="What happened? (optional)" multiline value={details} onChangeText={setDetails} />
      <ErrorText message={error} />
      <Button
        title="Send report"
        variant="danger"
        onPress={async () => {
          try {
            await api("/api/v1/reports/", { method: "POST", body: { booking: bookingId, reason, details } });
            setDone(true);
          } catch (err) {
            setError(fieldErrors(err).form ?? "We couldn't send the report. Please try again.");
          }
        }}
      />
      <Button title="Cancel" variant="secondary" onPress={() => setOpen(false)} />
    </Card>
  );
}

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: booking, setData, reload, error, loading } = useApi<Booking>(`/api/v1/bookings/${id}/`);

  if (loading && !booking) return <Loading />;
  if (!booking) return <Screen><ErrorText message={error ?? "Booking not found."} /></Screen>;

  const other = booking.my_role === "client" ? booking.creator_name : booking.client_name;

  async function message() {
    if (booking!.my_role === "client") {
      const conversation = await api<Conversation>("/api/v1/conversations/", { method: "POST", body: { creator: booking!.creator } });
      router.push(`/chat/${conversation.id}`);
    } else {
      router.push("/messages");
    }
  }

  return (
    <Screen>
      <View style={{ gap: space.sm }}>
        <T variant="h1">Booking with {other}</T>
        <StatusBadge status={booking.status} />
        <BookingTimeline status={booking.status} confirmedAt={booking.confirmed_at} />
        {booking.hired_by_studio && (
          <T tone="muted">{booking.my_role === "creator" ? `Freelance job for ${booking.client_name}.` : "Freelance booking."}</T>
        )}
        {booking.project !== null && (
          <Pressable
            onPress={() => router.push(`/projects/${booking.project!}`)}
            accessibilityRole="link"
            accessibilityLabel={`Open project ${booking.project_title ?? ""}`}
          >
            <T tone="brand" bold>
              Part of project: {booking.project_title ?? "Project"}
              {booking.project_role ? ` · ${PROJECT_ROLE_LABEL[booking.project_role]}` : ""}
            </T>
          </Pressable>
        )}
      </View>
      <Card>
        <T>
          {booking.package_title ?? "Custom request"} · {formatDays(booking.event_dates, booking.event_date)}
        </T>
        <T tone="muted">
          {booking.event_location}, {booking.event_district}
        </T>
        {booking.is_quote ? (
          <T variant="small" tone="muted">
            Price request: the client asked a few creators.
          </T>
        ) : null}
        <T>Offer: {formatNPR(booking.offered_price_npr)}</T>
        {booking.agreed_price_npr !== null && <T bold>Agreed: {formatNPR(booking.agreed_price_npr)}</T>}
        {booking.status === "countered" && (
          <Alert tone="warning">
            Counter-offer {formatNPR(booking.counter_price_npr)}
            {booking.counter_note ? `: ${booking.counter_note}` : ""}
          </Alert>
        )}
        {booking.details ? <T tone="muted">{booking.details}</T> : null}
        {booking.cancellation_text ? (
          <T variant="small" tone="muted">
            If cancelled: {booking.cancellation_text}
          </T>
        ) : null}
      </Card>
      <Actions booking={booking} onChange={setData} />
      {booking.delivery_link ? (
        <Card>
          <T variant="h3">{booking.my_role === "client" ? "Your files" : "Files you delivered"}</T>
          {booking.delivery_note ? <T>{booking.delivery_note}</T> : null}
          <Button title="Open delivery folder" icon="external-link" variant="secondary" onPress={() => Linking.openURL(booking.delivery_link)} />
        </Card>
      ) : null}
      <Deliverables booking={booking} />
      <Payments booking={booking} onChange={reload} />
      {booking.crew.length > 0 && (
        <Card>
          <SectionTitle title="Crew for this job" />
          <T variant="small" tone="muted">
            Only your studio sees this.
          </T>
          {booking.crew.map((crew) => (
            <Pressable key={crew.id} onPress={() => router.push(`/booking/${crew.id}`)}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: space.sm }}>
                <T bold>{crew.creator_name}</T>
                <StatusBadge status={crew.status} />
              </View>
            </Pressable>
          ))}
        </Card>
      )}
      {booking.my_role === "client" && booking.status === "completed" && !booking.has_review && (
        <ReviewForm booking={booking} onDone={reload} />
      )}
      {booking.has_review && booking.my_role === "client" && <Alert tone="success">Thanks. Your review is on the creator&apos;s profile.</Alert>}
      <Button title={`Message ${other.split(" ")[0]}`} icon="message-square" variant="secondary" onPress={message} />
      <T variant="small" tone="muted">
        Payments aren&apos;t handled by PhotoSathi; agree any advance in chat.
      </T>
      <ReportProblem bookingId={booking.id} />
    </Screen>
  );
}
