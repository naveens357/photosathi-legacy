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

/**
 * Font families (D-033): Geist like the website, loaded in app/_layout.tsx.
 * React Native picks weight by family name for custom fonts, so each weight
 * is its own family.
 */
export const fonts = {
  regular: "Geist_400Regular",
  medium: "Geist_500Medium",
  semibold: "Geist_600SemiBold",
  mono: "FragmentMono_400Regular",
};

/** Type scale (playbook §3, D-033), sizes in points; headings tightly tracked. */
export const type = {
  h1: { fontSize: 30, lineHeight: 34, fontFamily: fonts.semibold, letterSpacing: -0.9 },
  h2: { fontSize: 22, lineHeight: 28, fontFamily: fonts.semibold, letterSpacing: -0.5 },
  h3: { fontSize: 18, lineHeight: 24, fontFamily: fonts.semibold, letterSpacing: -0.3 },
  body: { fontSize: 16, lineHeight: 24, fontFamily: fonts.regular },
  small: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: fonts.regular },
};

/** 4-point spacing scale. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };
