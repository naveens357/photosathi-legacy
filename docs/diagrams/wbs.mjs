/**
 * Builds PhotoSathi's Work Breakdown Structure (WBS) as one plain
 * black-and-white SVG tree (11-wbs.svg), from the shared data in
 * wbs-data.mjs. Run:
 *
 *     node docs/diagrams/wbs.mjs
 *
 * Levels follow the WBS numbering standard:
 *   1.0     the release (level 1)
 *   1.1     epics and Scrum phases (level 2): Sprint 0 set-up, the four
 *           feature epics, quality assurance, deployment, documentation
 *           and Scrum management
 *   1.1.1   deliverable work packages (level 3)
 *
 * The owner asked for one simple image: no key, no bold boxes, and no
 * priority, sprint or hours inside the boxes (those are in the WBS
 * dictionary, Appendix K). All ten epics sit side by side in one row
 * under the release box.
 * The figure has no caption of its own: the report adds one beneath it.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EPICS, PROJECT } from "./wbs-data.mjs";

const OUT = dirname(fileURLToPath(import.meta.url));

/** Escape text for SVG. */
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const PER_ROW = 10; // all epics side by side in one row, as the owner asked
const COL = 172; // distance between epic columns
const LEFT = 16;
const EPIC_W = 160;
const EPIC_H = 62; // room for a three-line group name
const KID_W = 143;
const KID_H = 56;
const KID_STEP = KID_H + 8;
/** Characters per line in a work-package box at 12 px. */
const WRAP = 22;

/** Split `text` into lines of at most `n` characters, on spaces. */
function wrap(text, n) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && (line + " " + word).length > n) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

const parts = [];
const W = LEFT + COL * (PER_ROW - 1) + EPIC_W + 20;
const midX = LEFT + (COL * (PER_ROW - 1) + EPIC_W) / 2;

/** Centred text, one <text> per line. */
function label(x, y, lines, cls) {
  lines.forEach((l, i) => {
    parts.push(`<text x="${x}" y="${y + (i - (lines.length - 1) / 2) * 16}" class="${cls}">${esc(l)}</text>`);
  });
}

// Level 1: the release.
parts.push(`<rect x="${midX - 210}" y="12" width="420" height="50" fill="#fff" stroke="#000" stroke-width="1"/>`);
label(midX, 37, [`${PROJECT.id} ${PROJECT.name.split(",")[0]}`, PROJECT.name.split(", ")[1]], "root");

/** Draw one row of epics hanging off a bus at `busY`. Returns the row's bottom. */
function row(epics, busY) {
  const centres = epics.map((_, i) => LEFT + i * COL + EPIC_W / 2);
  parts.push(`<path d="M${centres[0]} ${busY}H${centres[centres.length - 1]}" class="line"/>`);
  const epicY = busY + 18;
  let bottom = 0;
  epics.forEach((epic, i) => {
    const x = LEFT + i * COL;
    parts.push(
      `<path d="M${centres[i]} ${busY}V${epicY}" class="line"/>`,
      `<rect x="${x}" y="${epicY}" width="${EPIC_W}" height="${EPIC_H}" fill="#e8e8e8" stroke="#000" stroke-width="1"/>`,
    );
    const name = epic.short.split("\n");
    label(centres[i], epicY + EPIC_H / 2, [`${epic.id} ${name[0]}`, ...name.slice(1)], "epic");

    // Level 3: work packages hang off a spine near the epic's left side.
    const spine = x + 9;
    const kidX = x + 18;
    let lastMid = 0;
    epic.packages.forEach((wp, k) => {
      const y = epicY + EPIC_H + 10 + k * KID_STEP;
      // Could packages are marked, so the tree does not read them as guaranteed deliverables.
      const lines = wrap(`${wp.id} ${wp.name}${wp.moscow === "Could" ? " (Could)" : ""}`, WRAP);
      if (lines.length > 3) throw new Error(`${wp.id} name too long for its box: ${wp.name}`);
      parts.push(`<rect x="${kidX}" y="${y}" width="${KID_W}" height="${KID_H}" fill="#fff" stroke="#000" stroke-width="1"/>`);
      lines.forEach((l, n) => {
        parts.push(`<text x="${kidX + 8}" y="${y + KID_H / 2 + (n - (lines.length - 1) / 2) * 14.5}" class="kid">${esc(l)}</text>`);
      });
      lastMid = y + KID_H / 2;
      parts.push(`<path d="M${spine} ${lastMid}H${kidX}" class="line"/>`);
      bottom = Math.max(bottom, y + KID_H);
    });
    parts.push(`<path d="M${spine} ${epicY + EPIC_H}V${lastMid}" class="line"/>`);
  });
  return bottom;
}

const BUS1 = 84;
const row1 = EPICS.slice(0, PER_ROW);
const bottom1 = row(row1, BUS1);
parts.push(`<path d="M${midX} 62V${BUS1}" class="line"/>`);

const H = bottom1 + 14;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- PhotoSathi work breakdown structure. Built by docs/diagrams/wbs.mjs from wbs-data.mjs; edit those, not this file. -->
  <title>PhotoSathi work breakdown structure</title>
  <style>
    text { font-family: Arial, Helvetica, sans-serif; fill: #000; dominant-baseline: middle; }
    .root { font-size: 16px; text-anchor: middle; }
    .epic { font-size: 12.5px; text-anchor: middle; }
    .kid { font-size: 11.5px; }
    .line { fill: none; stroke: #000; stroke-width: 1; }
  </style>
  <rect width="${W}" height="${H}" fill="#fff"/>
  ${parts.join("\n  ")}
</svg>
`;
writeFileSync(join(OUT, "11-wbs.svg"), svg);
console.log(`wrote 11-wbs.svg (${W}x${H})`);
