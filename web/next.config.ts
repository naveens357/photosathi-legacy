/**
 * Next.js configuration for the PhotoSathi website.
 *
 * Kept minimal: pages call the Django API directly (D-021), so no proxy
 * rewrites are needed.
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default nextConfig;
