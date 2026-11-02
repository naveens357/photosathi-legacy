/**
 * Colour, type and spacing tokens for the mobile app (D-023, D-032, D-034).
 *
 * Same values as the website's globals.css, so both apps look like one
 * product. Light and dark follow the phone's setting.
 */
const light = {
  page: "#ffffff",
  surface: "#ffffff",
  sunken: "#f3f2f1",
  line: "#e4e2e0",
  lineStrong: "#767676",
  ink: "#111111",
  muted: "#4d4d4d",
  brand: "#004fcb",
  brandText: "#004fcb",
  brandSoft: "#eef4ff",
  onBrand: "#ffffff",
  accent: "#a8721c",
  successText: "#1d6b3a",
  successBg: "#e8f5ec",
  warningText: "#8a5a00",
  warningBg: "#fdf4e3",
  dangerText: "#b42318",
  dangerBg: "#fdecea",
  infoText: "#0b4a8f",
  infoBg: "#e8f1fb",
};

export type Palette = typeof light;

const dark: Palette = {
  page: "#0f1218",
  surface: "#171b23",
  sunken: "#1e232d",
  line: "#2c3340",
  lineStrong: "#6e7a8e",
  ink: "#eceff4",
  muted: "#a7b0bf",
  brand: "#5b8def",
  brandText: "#8ab0f5",
  brandSoft: "#16264a",
  onBrand: "#0b1220",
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

/**
 * The palette to draw with. The app is always light, white with black
 * text (D-040), like the website's default; the dark palette is kept for a
 * future setting.
 */
export function usePalette(): Palette {
  return light;
}

/** The dark palette, for a future in-app theme setting. */
export const darkPalette = dark;

/**
 * Font families (D-033, D-067): Manrope and Instrument Serif like the
 * website, loaded in app/_layout.tsx.
 * React Native picks weight by family name for custom fonts, so each weight
 * is its own family.
 */
export const fonts = {
  regular: "Manrope_400Regular",
  medium: "Manrope_500Medium",
  semibold: "Manrope_600SemiBold",
  bold: "Manrope_700Bold",
  mono: "FragmentMono_400Regular",
  // Editorial serif for h1 and h2, as on the website (D-056, D-067). It
  // has one weight, so headings get size rather than boldness.
  display: "InstrumentSerif_400Regular",
  displayItalic: "InstrumentSerif_400Regular_Italic",
};

/**
 * Type scale (playbook §3, D-033, D-056, D-067), sizes in points. h1 and
 * h2 use the Instrument Serif, set larger because it is light and narrow;
 * h3 and smaller stay in Manrope for quick reading.
 */
export const type = {
  h1: { fontSize: 36, lineHeight: 40, fontFamily: fonts.display, letterSpacing: -0.5 },
  h2: { fontSize: 28, lineHeight: 32, fontFamily: fonts.display, letterSpacing: -0.3 },
  h3: { fontSize: 18, lineHeight: 24, fontFamily: fonts.semibold, letterSpacing: -0.3 },
  body: { fontSize: 16, lineHeight: 24, fontFamily: fonts.regular },
  small: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: fonts.regular },
};

/** 4-point spacing scale. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
// Corners match the website (D-034): 12 px buttons and fields, as on Indeed.
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };
