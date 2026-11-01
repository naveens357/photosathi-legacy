/**
 * Root layout: fonts, theme, sign-in state, navbar, demo notice, the
 * "confirm your email" banner (D-053) and footer.
 */
import type { Metadata, Viewport } from "next";
import { Fragment_Mono, Geist, Noto_Sans_Devanagari, Playfair_Display } from "next/font/google";

import { LazyExtras } from "@/components/LazyExtras";
import { SetupGate } from "@/components/SetupGate";
import { DemoNotice } from "@/components/DemoNotice";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { VerifyEmailBanner } from "@/components/VerifyEmailBanner";
import { AuthProvider } from "@/lib/auth";
import { THEME_SCRIPT } from "@/lib/theme";

import "./globals.css";

// Typography (D-033): Geist for text and headings (a free neo-grotesk in
// the same family of shapes as the Neue Montreal used by Upwork and
// Lifted), Fragment Mono for small labels (as Lifted uses), and Noto Sans
// Devanagari for Nepali text. All three are open-licence Google Fonts.
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const fragmentMono = Fragment_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-fragment-mono",
  display: "swap",
});
// Headings (D-056): Playfair Display, an editorial serif, gives page and
// section titles the feel of a photo magazine. Body text, buttons and
// forms stay in Geist for the clean marketplace look (D-034).
const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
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
      className={`${geist.variable} ${fragmentMono.variable} ${playfair.variable} ${devanagari.variable}`}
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
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
          <LazyExtras />
          <SetupGate />
        </AuthProvider>
      </body>
    </html>
  );
}
