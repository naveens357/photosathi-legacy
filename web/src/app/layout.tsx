/**
 * Root layout: fonts, theme, sign-in state, navbar, demo notice, the
 * "confirm your email" banner (D-053) and footer.
 */
import type { Metadata, Viewport } from "next";
import { Fragment_Mono, Instrument_Serif, Manrope, Noto_Sans_Devanagari } from "next/font/google";

import { AppSidebar } from "@/components/AppSidebar";
import { LazyExtras } from "@/components/LazyExtras";
import { SetupGate } from "@/components/SetupGate";
import { DemoNotice } from "@/components/DemoNotice";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { VerifyEmailBanner } from "@/components/VerifyEmailBanner";
import { AuthProvider } from "@/lib/auth";
import { THEME_SCRIPT } from "@/lib/theme";

import "./globals.css";

// Typography (D-033, D-067): Manrope for text, buttons and forms (a warm,
// slightly rounded grotesk that reads as hand-drawn rather than default),
// Fragment Mono for small labels (as Lifted uses), and Noto Sans
// Devanagari for Nepali text. All are open-licence Google Fonts, free for
// commercial use; most "free" fonts on sites like dafont are personal-use
// only and can't be used on a public product.
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const fragmentMono = Fragment_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-fragment-mono",
  display: "swap",
});
// Headings (D-056, D-067): Instrument Serif, a narrow editorial serif
// used by design studios and photo magazines, in one regular weight with
// an italic for the emphasised word. It replaces Playfair Display, whose
// heavy bold looked like a template.
const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});
const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600"],
  variable: "--font-devanagari",
  display: "swap",
});

const DESCRIPTION =
  "Find, compare, message and hire photographers and cinematographers in Nepal, " +
  "with reviews only from real, completed bookings.";

export const metadata: Metadata = {
  // D-064: absolute links in share previews (Facebook, Viber, WhatsApp).
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "PhotoSathi", template: "%s | PhotoSathi" },
  description: DESCRIPTION,
  openGraph: {
    siteName: "PhotoSathi",
    type: "website",
    locale: "en_NP",
    title: "PhotoSathi",
    description: DESCRIPTION,
    images: [{ url: "/brand/logo-full.webp", alt: "PhotoSathi" }],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1218" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets data-theme before React loads, so the server
    // markup can't match it exactly; that difference is expected.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${manrope.variable} ${fragmentMono.variable} ${instrumentSerif.variable} ${devanagari.variable}`}
    >
      <head>
        {/* Runs before first paint so a dark-theme user never sees a white flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only rounded-sm bg-surface px-4 py-2 focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50"
        >
          Skip to content
        </a>
        <AuthProvider>
          <DemoNotice />
          <Navbar />
          <VerifyEmailBanner />
          {/* D-069: signed-in pages get a side navigation on large screens. */}
          <div className="flex flex-1">
            <AppSidebar />
            <main id="main" className="min-w-0 flex-1">
              {children}
            </main>
          </div>
          <SiteFooter />
          <LazyExtras />
          <SetupGate />
        </AuthProvider>
      </body>
    </html>
  );
}
