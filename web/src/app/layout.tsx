/**
 * Root layout: fonts, theme, sign-in state, navbar, demo notice, the
 * "confirm your email" banner (D-053) and footer.
 */
import type { Metadata, Viewport } from "next";
import { Fragment_Mono, Geist, Noto_Sans_Devanagari } from "next/font/google";

import { ChatDock } from "@/components/ChatDock";
import { CompareBar } from "@/components/Compare";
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
const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600"],
  variable: "--font-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "PhotoSathi", template: "%s | PhotoSathi" },
  description:
    "Find, compare, message and hire photographers and cinematographers in Nepal, " +
    "with reviews only from real, completed bookings.",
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
      className={`${geist.variable} ${fragmentMono.variable} ${devanagari.variable}`}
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
          <CompareBar />
          <ChatDock />
          <SetupGate />
        </AuthProvider>
      </body>
    </html>
  );
}
