/**
 * Contrast check for PhotoSathi's colour tokens (D-023, playbook §4).
 *
 * Reads the light and dark token values from src/app/globals.css and
 * checks every text/background pair the UI uses against WCAG AA:
 * 4.5:1 for normal text, 3:1 for large text and meaningful graphics.
 *
 * Run: npm run check:contrast   (exits with code 1 if any pair fails)
 */
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

/** Collect `--name: #hex;` values from one CSS block. */
function tokens(selector) {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map(([, name, hex]) => [name, hex]),
  );
}

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// [foreground, background, minimum ratio, where it is used]
const PAIRS = [
  ["ink", "page", 4.5, "body text"],
  ["ink", "surface", 4.5, "text on cards"],
  ["muted", "page", 4.5, "secondary text"],
  ["muted", "surface", 4.5, "secondary text on cards"],
  ["muted", "surface-sunken", 4.5, "secondary text on sunken areas"],
  ["brand-text", "surface", 4.5, "links"],
  ["brand-text", "page", 4.5, "links on page"],
  ["brand-text", "brand-soft", 4.5, "selected chips"],
  ["on-brand", "brand", 4.5, "primary button label"],
  ["on-brand", "brand-hover", 4.5, "primary button hover"],
  ["ink", "neutral-button", 4.5, "grey secondary button"],
  ["ink", "neutral-button-hover", 4.5, "grey secondary button hover"],
  ["brand-text", "brand-soft", 4.5, "outline button hover"],
  ["focus", "page", 3, "focus ring"],
  ["focus", "surface", 3, "focus ring on cards"],
  ["line-strong", "surface", 3, "form field borders"],
  ["accent", "surface", 3, "rating stars (graphic)"],
  ["success-text", "success-bg", 4.5, "success messages"],
  ["warning-text", "warning-bg", 4.5, "warnings"],
  ["danger-text", "danger-bg", 4.5, "errors"],
  ["danger-text", "surface", 4.5, "destructive buttons"],
  ["info-text", "info-bg", 4.5, "info messages"],
  ["on-deep", "deep", 4.5, "text on dark bands"],
  ["on-deep-muted", "deep", 4.5, "secondary text on dark bands"],
  ["on-deep", "deep-raised", 4.5, "text on raised dark cards"],
  ["on-highlight", "highlight", 4.5, "bright button label"],
  ["highlight", "deep", 3, "white button against navy band"],
  ["on-deep-muted", "deep-raised", 4.5, "secondary text on raised navy"],
];

let failures = 0;
for (const theme of [":root", '[data-theme="dark"]']) {
  const values = tokens(theme);
  console.log(`\n${theme === ":root" ? "Light" : "Dark"} theme`);
  for (const [fg, bg, min, use] of PAIRS) {
    const value = ratio(values[fg], values[bg]);
    const ok = value >= min;
    if (!ok) failures += 1;
    console.log(
      `  ${ok ? "pass" : "FAIL"}  ${value.toFixed(2).padStart(5)}:1 (need ${min})  ${fg} on ${bg}  - ${use}`,
    );
  }
}
console.log(failures ? `\n${failures} pair(s) fail WCAG AA.` : "\nAll pairs pass WCAG AA.");
process.exit(failures ? 1 : 0);
