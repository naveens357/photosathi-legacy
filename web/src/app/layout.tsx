/**
 * Root layout: fonts, theme, sign-in state, navbar, demo notice and footer.
 */
import type { Metadata, Viewport } from "next";
import { Inter, Manrope, Noto_Sans_Devanagari } from "next/font/google";

import { DemoNotice } from "@/components/DemoNotice";
import { Navbar } from "@/components/Navbar";
import { Container } from "@/components/ui";
import { AuthProvider } from "@/lib/auth";
import { THEME_SCRIPT } from "@/lib/theme";

import "./globals.css";

// Typography (D-023, playbook §3): Inter for interface and body text,
// Manrope for headings, Noto Sans Devanagari for Nepali text.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const manrope = Manrope({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-manrope",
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
    { media: "(prefers-color-scheme: light)", color: "#fafbf9" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1412" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets data-theme before React loads, so the server
    // markup can't match it exactly; that difference is expected.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${manrope.variable} ${devanagari.variable}`}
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
          <main id="main" className="flex-1">
            {children}
          </main>
          <footer className="mt-16 border-t border-line py-8">
            <Container className="type-body-sm flex flex-wrap justify-between gap-2 text-muted">
              <span>PhotoSathi prototype · Final Year Project, Islington College</span>
              <span>Reviews only come from completed PhotoSathi bookings.</span>
            </Container>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
