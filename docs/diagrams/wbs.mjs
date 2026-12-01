/**
 * Builds PhotoSathi's Work Breakdown Structure (WBS) as an SVG file.
 *
 * Layout follows the module's WBS example: the project at the top, one
 * coloured box per phase in a row, and each phase's work packages stacked
 * below it as grey boxes joined to a vertical line. Run:
 *
 *     node docs/diagrams/wbs.mjs
 *
 * The phases follow the Scrum process the project uses (D-011): backlog,
 * sprint backlog, design, development, testing, deployment, maintenance.
 * Development packages are the modules actually built (README §3).
 * The figure has no caption of its own: the report adds one beneath it.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));

/** Escape text for SVG. */
const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Phases: label, fill, border, text colour, work packages.
 * A "\n" in a package name breaks the line inside its box.
 */
const PHASES = [
  ["1. Product Backlog", "#ffe6cc", "#d79b00", "#000", [
    "1.1 Analyse\nBusiness Needs",
    "1.2 Risk\nIdentification",
    "1.3 Cost and Time\nEstimation",
    "1.4 Requirements\nCollection",
    "1.5 Competitor\nAnalysis",
    "1.6 Software and\nHardware Planning",
  ]],
  ["2. Sprint Backlog", "#f5f5f5", "#666666", "#333", [
    "2.1 Sprint\nPlanning",
    "2.2 User Story\nPrioritisation",
    "2.3 Task Scheduling\n(Trello)",
    "2.4 Timeline\nCreation",
  ]],
  ["3. System Design", "#dae8fc", "#6c8ebf", "#000", [
    "3.1 Use Case\nModelling",
    "3.2 Activity\nDiagrams",
    "3.3 Database\nDesign",
    "3.4 Booking State\nMachine",
    "3.5 API Design",
    "3.6 UI\nPrototyping",
  ]],
  ["4. Development", "#d5e8d4", "#82b366", "#000", [
    "4.1 Authentication\nModule",
    "4.2 Creator Profile &\nPortfolio Module",
    "4.3 Search and\nCompare Module",
    "4.4 Booking\nModule",
    "4.5 Real-time\nChat Module",
    "4.6 Payments and\nDeliverables Module",
    "4.7 Review and\nRating Module",
    "4.8 Studios and\nProjects Module",
    "4.9 Business Manager\nand CRM Module",
    "4.10 Admin\nModule",
    "4.11 Mobile\nApp",
  ]],
  ["5. Testing", "#fa6800", "#c73500", "#000", [
    "5.1 Unit\nTesting",
    "5.2 API and\nIntegration Testing",
    "5.3 Security\nTesting",
    "5.4 Usability\nTesting",
    "5.5 User Acceptance\nTesting",
  ]],
  ["6. Deployment", "#6d8764", "#3a5431", "#fff", [
    "6.1 Server Setup\n(Docker, Nginx)",
    "6.2 CI Pipeline\n(GitHub Actions)",
    "6.3 Database\nBackups",
    "6.4 Go-Live",
  ]],
  ["7. Maintenance", "#ea6b66", "#b85450", "#fff", [
    "7.1 Bug Fixes",
    "7.2 Feature\nEnhancements",
    "7.3 Performance\nMonitoring",
    "7.4 Security\nUpdates",
  ]],
];

const COL = 180; // distance between phase columns
const LEFT = 30;
const PHASE_W = 140;
const PHASE_H = 32;
const PHASE_Y = 120;
const KID_W = 130;
const KID_GAP = 58; // distance between work-package boxes
const W = LEFT * 2 + COL * (PHASES.length - 1) + PHASE_W + 30;

const parts = [];

/** Centred text, one <text> per line. */
function label(x, y, text, cls, colour = "#000") {
  const lines = text.split("\n");
  lines.forEach((l, i) => {
    const ty = y + (i - (lines.length - 1) / 2) * 14;
    parts.push(`<text x="${x}" y="${ty}" class="${cls}" fill="${colour}">${esc(l)}</text>`);
  });
}

/** Arrow (solid line ending in a filled head). */
function arrow(d) {
  parts.push(`<path d="${d}" class="link"/>`);
}

// Project box and the bus that feeds every phase.
const centres = PHASES.map((_, i) => LEFT + i * COL + PHASE_W / 2);
const midX = (centres[0] + centres[centres.length - 1]) / 2;
parts.push(`<rect x="${midX - 70}" y="20" width="140" height="46" fill="#66ffff" stroke="#000" stroke-width="1"/>`);
label(midX, 43, "PhotoSathi", "root");
parts.push(`<path d="M${midX} 66V92M${centres[0]} 92H${centres[centres.length - 1]}" class="line"/>`);

let bottom = 0;
PHASES.forEach(([name, fill, stroke, text, kids], i) => {
  const x = LEFT + i * COL;
  const cx = centres[i];
  arrow(`M${cx} 92V${PHASE_Y}`);
  parts.push(`<rect x="${x}" y="${PHASE_Y}" width="${PHASE_W}" height="${PHASE_H}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`);
  label(cx, PHASE_Y + PHASE_H / 2, name, "phase", text);

  // Work packages hang off a vertical line near the phase box's left side.
  const spine = x + 28;
  const kidX = x + 46;
  let lastMid = 0;
  kids.forEach((kid, k) => {
    const y = PHASE_Y + PHASE_H + 26 + k * KID_GAP;
    const h = 42;
    parts.push(
      `<rect x="${kidX + 3}" y="${y + 3}" width="${KID_W}" height="${h}" fill="#cfcfcf"/>`,
      `<rect x="${kidX}" y="${y}" width="${KID_W}" height="${h}" fill="url(#kid)" stroke="#666" stroke-width="1"/>`,
    );
    label(kidX + KID_W / 2, y + h / 2, kid, "kid");
    lastMid = y + h / 2;
    arrow(`M${spine} ${lastMid}H${kidX}`);
    bottom = Math.max(bottom, y + h + 3);
  });
  parts.push(`<path d="M${spine} ${PHASE_Y + PHASE_H}V${lastMid}" class="line"/>`);
});

const H = bottom + 20;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- PhotoSathi work breakdown structure. Built by docs/diagrams/wbs.mjs; edit that file, not this one. -->
  <title>PhotoSathi work breakdown structure</title>
  <defs>
    <linearGradient id="kid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7f7f7"/><stop offset="1" stop-color="#bdbdbd"/></linearGradient>
    <marker id="head" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#333"/></marker>
    <style>
      text { font-family: Arial, Helvetica, sans-serif; text-anchor: middle; dominant-baseline: middle; }
      .root { font-size: 15px; font-weight: 700; }
      .phase { font-size: 13px; }
      .kid { font-size: 11.5px; }
      .line { fill: none; stroke: #333; stroke-width: 1.3; }
      .link { fill: none; stroke: #333; stroke-width: 1.3; marker-end: url(#head); }
    </style>
  </defs>
  <rect width="${W}" height="${H}" fill="#fff"/>
  ${parts.join("\n  ")}
</svg>
`;
writeFileSync(join(OUT, "11-wbs.svg"), svg);
console.log(`wrote 11-wbs.svg (${W}x${H})`);
