/**
 * Root layout: wraps every page with sign-in state, the navbar and footer.
 */
import type { Metadata } from "next";

import { Navbar } from "@/components/Navbar";
import { Container } from "@/components/ui";
import { AuthProvider } from "@/lib/auth";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "PhotoSathi", template: "%s | PhotoSathi" },
  description:
    "Find, compare, message and hire photographers and cinematographers in Nepal, " +
    "with reviews only from real, completed bookings.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <AuthProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="mt-16 border-t border-line bg-white py-6 text-sm text-muted">
            <Container className="flex flex-wrap justify-between gap-2">
              <span>PhotoSathi prototype</span>
              <span>Every review comes from a real, completed booking.</span>
            </Container>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
