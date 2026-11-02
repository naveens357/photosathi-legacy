/**
 * PhotoSathi's shared UI components (D-023, playbook §11).
 *
 * Every page builds from these, so spacing, type, colour and states stay
 * consistent. Styles only use the semantic tokens from globals.css, which
 * is what makes the dark theme work everywhere.
 */
import {
  AlertTriangle,
  Aperture,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Info,
  type LucideIcon,
  Star,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { formatNPR, RATE_LABEL } from "@/lib/format";
import type { RateType } from "@/lib/types";

/* ---------- Layout ---------- */

/** Centred page container: 1200 px max, 16/24/32 px gutters (playbook §5). */
/**
 * Centred page width (D-074): content up to 1320 px, so lines stay easy to
 * read on big screens; `wide` (header and footer) up to 1600 px, so they
 * reach further across wide monitors.
 */
export function Container({
  className = "",
  wide = false,
  ...props
}: ComponentProps<"div"> & { wide?: boolean }) {
  return (
    <div
      // A page that sets its own max width (e.g. a narrow form) gets only
      // that one; two max-w classes would fight over CSS order.
      className={`mx-auto w-full ${/(^|\s)max-w-/.test(className) ? "" : wide ? "max-w-[1600px]" : "max-w-[1320px]"} px-4 sm:px-6 lg:px-8 ${className}`}
      {...props}
    />
  );
}

/** A page heading with optional supporting line and actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="type-h1">{title}</h1>
        {description && <p className="type-body mt-1 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** A bordered surface for grouped, independent content. Not for every block. */
export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div
      className={`rounded-md border border-line bg-surface p-5 sm:p-6 ${className}`}
      {...props}
    />
  );
}

/* ---------- Buttons ---------- */

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "bright" | "outlineLight";
type Size = "sm" | "md" | "lg";

// Buttons after Indeed's (D-034): 12 px corners and bold labels; solid
// blue for the main action, grey for secondary actions, a blue outline for
// alternatives, and white / outline-white for buttons on navy bands.
const VARIANT: Record<Variant, string> = {
  primary: "bg-brand text-on-brand hover:bg-brand-hover",
  secondary: "bg-neutral-button text-ink hover:bg-neutral-button-hover",
  outline: "border border-brand-text bg-surface text-brand-text hover:bg-brand-soft",
  ghost: "text-ink hover:bg-sunken",
  danger: "border border-danger-border bg-surface text-danger-text hover:bg-danger-bg",
  bright: "bg-highlight text-on-highlight hover:bg-brand-soft",
  outlineLight: "border border-on-deep/60 text-on-deep hover:border-on-deep hover:bg-on-deep/10",
};

// 44 px default height for comfortable touch targets (playbook §10).
const SIZE: Record<Size, string> = {
  sm: "h-9 px-3.5 type-body-sm",
  md: "h-11 px-4 type-body",
  lg: "h-12 px-6 type-body",
};

function buttonClasses(variant: Variant, size: Size, className: string) {
  return (
    "inline-flex items-center justify-center gap-2 rounded-md font-bold whitespace-nowrap " +
    // D-067: a slight press-in, like a physical button.
    "transition-[background-color,border-color,opacity,transform] duration-150 ease-standard " +
    "active:scale-[0.97] " +
    "disabled:cursor-not-allowed disabled:opacity-55 " +
    `${VARIANT[variant]} ${SIZE[size]} ${className}`
  );
}

/**
 * A button. `loading` shows a spinner, blocks repeat clicks and tells
 * screen readers the action is in progress.
 */
export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon: Icon,
  className = "",
  children,
  disabled,
  ...props
}: ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: LucideIcon;
}) {
  return (
    <button
      className={buttonClasses(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        // A turning lens aperture, in keeping with the photo theme (D-054).
        <Aperture className="lens-turn h-4 w-4" aria-hidden />
      ) : (
        Icon && <Icon className="h-4 w-4" aria-hidden />
      )}
      {children}
    </button>
  );
}

/** A link styled as a button (navigation, not an action). */
export function ButtonLink({
  variant = "primary",
  size = "md",
  icon: Icon,
  className = "",
  children,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size; icon?: LucideIcon }) {
  return (
    <Link className={buttonClasses(variant, size, className)} {...props}>
      {Icon && <Icon className="h-4 w-4" aria-hidden />}
      {children}
    </Link>
  );
}

/* ---------- Form controls ---------- */

const FIELD =
  "w-full rounded-md border border-line-strong bg-surface px-3 text-ink type-body " +
  "placeholder:text-muted transition-colors duration-150 " +
  "focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30 " +
  "aria-[invalid=true]:border-danger-text disabled:opacity-60";

// Safe defaults (D-050): text stops at 200 characters, numbers are whole,
// non-negative and at most NPR 10 crore (the API's cap), and dates stop
// two years ahead. Any field can pass its own tighter limits.
const MAX_NPR = 100_000_000;
const TEXT_TYPES = [undefined, "text", "search", "email", "url", "tel", "password"];

/** The date two years from today, as YYYY-MM-DD. */
function twoYearsAhead(): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 2);
  return date.toISOString().slice(0, 10);
}

/** Single-line input (44 px tall) with safe length, number and date limits. */
export function Input({ className = "", type, ...props }: ComponentProps<"input">) {
  const limits: ComponentProps<"input"> = TEXT_TYPES.includes(type)
    ? { maxLength: 200 }
    : type === "number"
      ? { min: 0, max: MAX_NPR, step: 1 }
      : type === "date"
        ? { max: twoYearsAhead() }
        : {};
  return <input className={`${FIELD} h-11 ${className}`} type={type} {...limits} {...props} />;
}

/** Multi-line text input. */
export function Textarea({ className = "", ...props }: ComponentProps<"textarea">) {
  // Never unlimited (D-050); fields with a smaller API limit pass their own.
  return <textarea className={`${FIELD} py-2 ${className}`} maxLength={2000} {...props} />;
}

/** Native dropdown: accessible and familiar on phones. */
export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select className={`${FIELD} h-11 ${className}`} {...props} />;
}

/**
 * A labelled form field: visible label, optional hint, and an error shown
 * next to the field (never placeholder-only labels, playbook §8).
 */
export function Field({
  label,
  hint,
  error,
  required,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="type-body-sm block font-medium">
        {label}
        {required && <span className="text-muted"> (required)</span>}
      </span>
      {children}
      {hint && !error && <span className="type-body-sm block text-muted">{hint}</span>}
      {error && (
        <span className="type-body-sm flex items-start gap-1.5 text-danger-text">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {error}
        </span>
      )}
    </label>
  );
}

/** A checkbox with its label to the right. */
export function Checkbox({ label, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className="type-body-sm flex min-h-8 cursor-pointer items-center gap-2.5">
      <input type="checkbox" className="h-4 w-4 shrink-0 accent-brand" {...props} />
      <span>{label}</span>
    </label>
  );
}

/* ---------- Status and feedback ---------- */

type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

const TONE: Record<Tone, string> = {
  neutral: "border-line bg-sunken text-ink",
  brand: "border-transparent bg-brand-soft text-brand-text",
  success: "border-success-border bg-success-bg text-success-text",
  warning: "border-warning-border bg-warning-bg text-warning-text",
  danger: "border-danger-border bg-danger-bg text-danger-text",
  info: "border-info-border bg-info-bg text-info-text",
};

/** A small label. Pair colour with words or an icon, never colour alone. */
export function Badge({
  tone = "neutral",
  icon: Icon,
  children,
}: {
  tone?: Tone;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <span
      className={`type-body-sm inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${TONE[tone]}`}
    >
      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </span>
  );
}

const ALERT_ICON: Record<Exclude<Tone, "neutral" | "brand">, LucideIcon> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
  info: Info,
};

/**
 * An inline message box. Errors and successes are announced to screen
 * readers (role alert/status).
 */
export function Alert({
  tone,
  title,
  children,
}: {
  tone: keyof typeof ALERT_ICON;
  title?: string;
  children?: ReactNode;
}) {
  const Icon = ALERT_ICON[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`type-body-sm flex gap-3 rounded-sm border px-4 py-3 ${TONE[tone]}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}

/** Error message for a failed action; renders nothing without a message. */
export function ErrorText({ message }: { message: string | null | undefined }) {
  return message ? <Alert tone="danger">{message}</Alert> : null;
}

/** Confirmation of a completed action; renders nothing without a message. */
export function SuccessText({ message }: { message: string | null | undefined }) {
  return message ? <Alert tone="success">{message}</Alert> : null;
}

/** Explains why there's no content and offers the next step (playbook §9). */
export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-md border border-dashed border-line-strong px-6 py-12 text-center">
      <Icon className="mx-auto h-8 w-8 text-muted" aria-hidden />
      <p className="type-h4 mt-3">{title}</p>
      {text && <p className="type-body mx-auto mt-1 max-w-md text-muted">{text}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/**
 * The PhotoSathi loader (D-054): a camera that bobs gently and fires a
 * small flash. Decorative; the text next to it says what is happening.
 */
export function CameraLoader({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`camera-bob relative inline-grid place-items-center ${className}`}>
      <Camera className="h-8 w-8 text-brand-text" strokeWidth={1.75} />
      <span className="camera-flash absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-brand" />
    </span>
  );
}

/** A loading message with the camera loader; keeps layout calm (no fake progress). */
export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 py-16">
      <CameraLoader />
      <p className="type-body text-muted">{label}</p>
    </div>
  );
}

/**
 * A shimmering placeholder in the shape of content that is on its way
 * (D-054). Size it with classes, e.g. `h-4 w-1/2`.
 */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`skeleton block rounded-sm ${className}`} />;
}

/* ---------- Marketplace pieces ---------- */

/**
 * Verified badge. "Verified" has a defined meaning (D-023): a PhotoSathi
 * admin reviewed the creator's identity and portfolio. The tooltip and
 * screen-reader text say so.
 */
export function VerifiedBadge() {
  return (
    <span title="A PhotoSathi admin checked this creator's identity and portfolio.">
      <Badge tone="info" icon={BadgeCheck}>
        Verified
        <span className="sr-only">: identity and portfolio checked by a PhotoSathi admin</span>
      </Badge>
    </span>
  );
}

/**
 * Rating summary. Shows the score together with the review count, or a
 * plain "No reviews yet": never a rating without its count (playbook §6).
 */
export function Rating({ rating, count }: { rating: number | null; count: number }) {
  if (rating === null || count === 0) {
    return <span className="type-body-sm text-muted">No reviews yet</span>;
  }
  return (
    <span className="type-body-sm inline-flex items-center gap-1">
      <Star className="h-4 w-4 fill-accent text-accent" aria-hidden />
      <span className="font-semibold tabular-nums">{rating.toFixed(1)}</span>
      <span className="text-muted">
        ({count} review{count === 1 ? "" : "s"})
      </span>
      <span className="sr-only">, average {rating.toFixed(1)} out of 5</span>
    </span>
  );
}

/** Five stars for one review's score, with the number for screen readers. */
export function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden
          className={`h-4 w-4 ${star <= value ? "fill-accent text-accent" : "text-line-strong"}`}
        />
      ))}
    </span>
  );
}

/**
 * A price with its basis, e.g. "NPR 85,000 per day". Uses tabular numbers
 * so prices line up when compared (playbook §3).
 */
export function Price({
  amount,
  rate,
  prefix,
  size = "md",
}: {
  amount: number | null;
  rate?: RateType;
  prefix?: string;
  size?: "md" | "lg";
}) {
  if (amount === null) return <span className="type-body-sm text-muted">Price on request</span>;
  return (
    <span className="tabular-nums">
      {prefix && <span className="type-body-sm text-muted">{prefix} </span>}
      <span className={`font-semibold ${size === "lg" ? "type-h3" : "type-body"}`}>
        {formatNPR(amount)}
      </span>
      {rate && <span className="type-body-sm text-muted"> {RATE_LABEL[rate]}</span>}
    </span>
  );
}
