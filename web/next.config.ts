/**
 * Next.js configuration for the PhotoSathi website.
 *
 * Kept minimal: pages call the Django API directly (D-021). In production
 * Nginx serves both on one address (D-031), so no rewrites are needed.
 *
 * Security headers on every page (D-051): no framing by other sites
 * (clickjacking), no MIME sniffing, no camera/microphone/location access,
 * and a Content-Security-Policy that blocks plugins, <base> hijacking and
 * forms posting to other sites. Scripts and media sources are left open
 * because Google Sign-In and YouTube/Vimeo/Drive players load from those
 * services.
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Production image ships only the files the server needs (D-031).
  output: "standalone",
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
