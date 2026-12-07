/**
 * Exports diagram SVGs as PNG images for the Word proposal and report.
 *
 * Word places PNGs more reliably than SVGs, so each SVG is rendered by
 * headless Microsoft Edge at twice its size (sharp when printed) and saved
 * beside it, with a copy in docs/proposal/figures. The SVG stays the
 * master copy: edit build.mjs or gantt.mjs, rebuild, then run:
 *
 *     node docs/diagrams/export-png.mjs [name ...]
 *
 * With no names, every numbered diagram SVG in this folder is exported.
 */
import { copyFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const FIGURES = join(DIR, "..", "proposal", "figures");
const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find(existsSync);
if (!EDGE) throw new Error("Microsoft Edge not found");

const names = process.argv.slice(2).length
  ? process.argv.slice(2).map((n) => n.replace(/\.svg$/, ""))
  : readdirSync(DIR).filter((f) => /^\d\d-.*\.svg$/.test(f)).map((f) => f.slice(0, -4));

for (const name of names) {
  const svg = join(DIR, `${name}.svg`);
  const png = join(DIR, `${name}.png`);
  const [, w, h] = readFileSync(svg, "utf8").match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  execFileSync(EDGE, [
    "--headless", "--disable-gpu", "--hide-scrollbars",
    "--force-device-scale-factor=2",
    `--window-size=${Math.ceil(w)},${Math.ceil(h)}`,
    `--screenshot=${png}`,
    pathToFileURL(svg).href,
  ], { stdio: "ignore" });
  copyFileSync(png, join(FIGURES, `${name}.png`));
  console.log("png", name);
}
