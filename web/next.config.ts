/**
 * Next.js configuration for the PhotoSathi website.
 *
 * Kept minimal: pages call the Django API directly (D-021). In production
 * Nginx serves both on one address (D-031), so no rewrites are needed.
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Production image ships only the files the server needs (D-031).
  output: "standalone",
};

export default nextConfig;
