/**
 * Small shared UI building blocks (buttons, inputs, cards, badges).
 *
 * Written in the shadcn/ui style (plain components + Tailwind classes) so
 * they can be swapped for generated shadcn/ui components later (D-021).
 */
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: "bg-brand-500 text-white hover:bg-brand-600 disabled:bg-brand-500/50",
  secondary: "border border-line bg-white text-ink hover:bg-stone-50",
  ghost: "text-ink hover:bg-stone-100",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
};

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium " +
  "transition-colors disabled:cursor-not-allowed focus-visible:outline-2 " +
  "focus-visible:outline-offset-2 focus-visible:outline-brand-500";

/** A button. `variant` picks the colour scheme. */
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button className={`${BUTTON_BASE} ${VARIANT_CLASSES[variant]} ${className}`} {...props} />
  );
}

/** A link that looks like a button. */
export function ButtonLink({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${BUTTON_BASE} ${VARIANT_CLASSES[variant]} ${className}`} {...props} />;
}

const FIELD_CLASSES =
  "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm placeholder:text-muted " +
  "focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";

/** A text input. */
export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`${FIELD_CLASSES} ${className}`} {...props} />;
}

/** A multi-line text input. */
export function Textarea({ className = "", ...props }: ComponentProps<"textarea">) {
  return <textarea className={`${FIELD_CLASSES} ${className}`} {...props} />;
}

/** A dropdown. */
export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select className={`${FIELD_CLASSES} ${className}`} {...props} />;
}

/** A labelled form field: label text above the control, optional hint below. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/** A white rounded panel. */
export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`rounded-xl border border-line bg-white p-5 ${className}`} {...props} />;
}

/** A small pill label. */
export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "brand" | "green" | "amber" | "red" | "blue";
  children: ReactNode;
}) {
  const tones = {
    neutral: "bg-stone-100 text-stone-700",
    brand: "bg-brand-50 text-brand-700",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-800",
    red: "bg-red-50 text-red-700",
    blue: "bg-sky-50 text-sky-700",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** Red error text for forms; renders nothing when there's no message. */
export function ErrorText({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
      {message}
    </p>
  );
}

/** Green confirmation text; renders nothing when there's no message. */
export function SuccessText({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
      {message}
    </p>
  );
}

/** "Verified" badge shown for creators an admin has checked. */
export function VerifiedBadge() {
  return (
    <Badge tone="blue">
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
        <path d="M10 1.5l2.4 1.8 3 .1.9 2.8 2.3 1.9-1 2.8 1 2.8-2.3 1.9-.9 2.8-3 .1L10 18.5l-2.4-1.8-3-.1-.9-2.8L1.4 12l1-2.8-1-2.8 2.3-1.9.9-2.8 3-.1L10 1.5zm-1.2 11.6l5-5-1.1-1.1-3.9 3.9-1.8-1.8-1.1 1.1 2.9 2.9z" />
      </svg>
      Verified
    </Badge>
  );
}

/** Star rating display, e.g. ★★★★☆ 4.2 (12). */
export function Stars({ rating, count }: { rating: number | null; count?: number }) {
  if (rating === null) return <span className="text-sm text-muted">No reviews yet</span>;
  const full = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span className="text-gold-500" aria-hidden>
        {"★".repeat(full)}
        <span className="text-stone-300">{"★".repeat(5 - full)}</span>
      </span>
      <span className="font-medium">{rating.toFixed(1)}</span>
      {count !== undefined && <span className="text-muted">({count})</span>}
      <span className="sr-only">{rating} out of 5 stars</span>
    </span>
  );
}

/** Page-width container with side padding. */
export function Container({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`mx-auto w-full max-w-6xl px-4 ${className}`} {...props} />;
}
