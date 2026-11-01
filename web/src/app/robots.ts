/**
 * /robots.txt (D-066): search engines may read the public pages (home,
 * search, profiles, compare) and are asked to skip the signed-in ones,
 * which would only show them a log-in prompt.
 */
import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

const PRIVATE = [
  "/account",
  "/bookings",
  "/dashboard",
  "/insights",
  "/messages",
  "/projects",
  "/quotes",
  "/saved",
  "/welcome",
  "/verify-email",
  "/reset-password",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: PRIVATE }],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
