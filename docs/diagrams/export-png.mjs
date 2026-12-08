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
 * SCALE sets the pixel ratio (default 2). SCALE=3.125 gives 300 DPI when
 * the image is placed in Word at its natural 96 DPI size.
 */
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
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
const SCALE = Number(process.env.SCALE || 2);

const names = process.argv.slice(2).length
  ? process.argv.slice(2).map((n) => n.replace(/\.svg$/, ""))
  : readdirSync(DIR).filter((f) => /^\d\d-.*\.svg$/.test(f)).map((f) => f.slice(0, -4));

for (const name of names) {
  const svg = join(DIR, `${name}.svg`);
  const png = join(DIR, `${name}.png`);
  // Remove the old image first, so a late or failed Edge run cannot leave it in place.
  rmSync(png, { force: true });
  const [, w, h] = readFileSync(svg, "utf8").match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  execFileSync(EDGE, [
    // Its own profile on drive F: with the default profile, a headless Edge
    // hands off to an Edge window the owner already has open and exits
    // without writing the screenshot.
    "--headless", "--disable-gpu", "--hide-scrollbars", "--user-data-dir=F:/CLAUDE projects/scratch/photo-app/edge-profile-export",
    `--force-device-scale-factor=${SCALE}`,
    `--window-size=${Math.ceil(w)},${Math.ceil(h)}`,
    `--screenshot=${png}`,
    // A query string makes Edge load the file afresh instead of from its cache.
    `${pathToFileURL(svg).href}?v=${Date.now()}`,
  ], { stdio: "ignore" });
  // Edge's launcher can return before the screenshot is written: wait for
  // the file to appear and stop growing.
  let last = -1;
  for (let i = 0; i < 120; i++) {
    if (existsSync(png)) {
      const size = statSync(png).size;
      if (size > 0 && size === last) break;
      last = size;
    }
    execFileSync(process.execPath, ["-e", "setTimeout(() => {}, 250)"]);
  }
  if (!existsSync(png)) throw new Error(`Edge did not write ${name}.png`);
  copyFileSync(png, join(FIGURES, `${name}.png`));
  console.log("png", name);
}
