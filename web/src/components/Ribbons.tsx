/**
 * Decorative ribbons behind a section (D-074), like the sweeping bands
 * behind Upwork's testimonials: two broad curves in the brand blue and a
 * thin gold one, fading at the ends so cards on top stay easy to read.
 *
 * Pure decoration: hidden from screen readers, never catches clicks, and
 * drawn as one inline SVG so it costs no extra download.
 */
export function Ribbons({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 1600 700"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute inset-0 -z-10 h-full w-full ${className}`}
    >
      <defs>
        <linearGradient id="ribbon-blue" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--brand)" stopOpacity="0" />
          <stop offset="0.25" stopColor="var(--brand)" stopOpacity="0.55" />
          <stop offset="0.7" stopColor="var(--brand)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--brand)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ribbon-soft" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="var(--brand)" stopOpacity="0" />
          <stop offset="0.5" stopColor="var(--brand)" stopOpacity="0.16" />
          <stop offset="1" stopColor="var(--brand)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ribbon-gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffc078" stopOpacity="0" />
          <stop offset="0.45" stopColor="#ffc078" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ff9f8a" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* A wide pale band sweeping up from the bottom left. */}
      <path
        d="M-100 640 C 300 560, 520 120, 900 160 S 1450 420, 1700 60 L 1700 230 C 1450 560, 1050 300, 880 320 S 380 700, -100 720 Z"
        fill="url(#ribbon-soft)"
      />
      {/* The main blue ribbon crossing behind the cards. */}
      <path
        d="M-100 520 C 260 470, 420 260, 760 300 S 1260 520, 1700 260 L 1700 330 C 1260 600, 980 380, 760 380 S 300 560, -100 600 Z"
        fill="url(#ribbon-blue)"
      />
      {/* A thin gold line echoing the headline colour (D-069). */}
      <path
        d="M-100 300 C 320 260, 560 520, 980 470 S 1460 200, 1700 230"
        fill="none"
        stroke="url(#ribbon-gold)"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}
