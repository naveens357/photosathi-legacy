/**
 * Colour, type and spacing tokens for the mobile app (D-023, D-032).
 *
 * Same values as the website's globals.css, so both apps look like one
 * product. Light and dark follow the phone's setting.
 */
import { useColorScheme } from "react-native";

const light = {
  page: "#fafbf9",
  surface: "#ffffff",
  sunken: "#f2f5f3",
  line: "#dce4de",
  lineStrong: "#7f8f88",
  ink: "#17211f",
  muted: "#58645f",
  brand: "#176b55",
  brandText: "#176b55",
  brandSoft: "#e9f4ef",
  onBrand: "#ffffff",
  accent: "#a8721c",
  successText: "#1d6b3a",
  successBg: "#e8f5ec",
  warningText: "#8a5a00",
  warningBg: "#fdf4e3",
  dangerText: "#b42318",
  dangerBg: "#fdecea",
  infoText: "#175c8a",
  infoBg: "#e8f2fa",
};

export type Palette = typeof light;

const dark: Palette = {
  page: "#0e1412",
  surface: "#151d1a",
  sunken: "#1b2522",
  line: "#2a3632",
  lineStrong: "#64786f",
  ink: "#e8efec",
  muted: "#a3b1ab",
  brand: "#4cc39a",
  brandText: "#6fd3b0",
  brandSoft: "#173029",
  onBrand: "#0b1311",
  accent: "#e2b65a",
  successText: "#7fd8a0",
  successBg: "#12291c",
  warningText: "#f1c46b",
  warningBg: "#2c2210",
  dangerText: "#ff9a8f",
  dangerBg: "#2f1513",
  infoText: "#8cc4ef",
  infoBg: "#11222f",
};

/** The palette for the phone's current light/dark setting. */
export function usePalette(): Palette {
  return useColorScheme() === "dark" ? dark : light;
}

/** Type scale (playbook §3), sizes in points. */
export const type = {
  h1: { fontSize: 28, lineHeight: 34, fontWeight: "700" as const },
  h2: { fontSize: 22, lineHeight: 28, fontWeight: "700" as const },
  h3: { fontSize: 18, lineHeight: 24, fontWeight: "600" as const },
  body: { fontSize: 16, lineHeight: 24 },
  small: { fontSize: 14, lineHeight: 20 },
  caption: { fontSize: 12, lineHeight: 16 },
};

/** 4-point spacing scale. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 6, md: 10, lg: 16 };
