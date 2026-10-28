/**
 * ESLint rules for the website (README §6: ESLint + Prettier).
 * Uses Next.js's recommended rules for React, accessibility and TypeScript.
 */
import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // Portfolio images are already compressed WebP served by Django
      // (D-006), so Next's <Image> optimiser would only add a second pass.
      "@next/next/no-img-element": "off",
    },
  },
  { ignores: ["node_modules/**", ".next/**", "next-env.d.ts"] },
];

export default eslintConfig;
