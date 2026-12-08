/**
 * Builds PhotoSathi's Work Breakdown Structure (WBS) as an SVG file.
 *
 * Layout follows the module's WBS example: the project at the top
 * (level 1), one coloured box per phase in a row (level 2), and each
 * phase's work packages stacked below it as grey boxes (level 3). Run:
 *
 *     node docs/diagrams/wbs.mjs
 *
 * The phases follow Scrum, the life cycle the project uses (D-011), and
 * the levels asked for in the module's proposal template:
 *   1. Initiation and Product Backlog: requirements become a prioritised backlog
 *   2. Sprint 0 (Design): UI/UX, database schema, API and UML design
 *   3. Development Sprints 1 to 5: each sprint is planned, built on the
 *      backend, web and mobile clients, integrated, reviewed and reflected on
 *   4. Testing: done inside every sprint, then usability testing and UAT
 *   5. Release and Deployment: server, CI, test builds, release management
 *   6. Documentation: user guide, developer guide, API and technical docs
 *   7. Scrum Management: the events and artefacts that run all project long
 * A dashed frame around phases 3 and 4 shows that they repeat in every
 * sprint. The figure has no caption of its own: the report adds
 * one beneath it.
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
 * A "\n" in a label breaks the line inside its box.
 */
const PHASES = [
  ["1. Initiation and\nProduct Backlog", "#ffe6cc", "#d79b00", "#000", [
    "1.1 Project Charter\nand Scope",
    "1.2 Requirements and\nUser Stories",
    "1.3 Survey and\nInterviews",
    "1.4 Competitor\nAnalysis",
    "1.5 Risk, Cost and\nTime Estimation",
    "1.6 Prioritised Backlog\n(MoSCoW)",
  ]],
  ["2. Sprint 0:\nDesign", "#dae8fc", "#6c8ebf", "#000", [
    "2.1 UI/UX Wireframes\n(Web and Mobile)",
    "2.2 Database Schema\n(ER Diagram)",
    "2.3 API Design\n(REST, WebSocket)",
    "2.4 UML Diagrams\n(Use Case, Activity)",
    "2.5 System\nArchitecture",
  ]],
  ["3. Development\nSprints 1 to 5", "#d5e8d4", "#82b366", "#000", [
    "3.1 Sprint\nPlanning",
    "3.2 Backend API\n(Django REST)",
    "3.3 Web Frontend\n(Next.js)",
    "3.4 Mobile App\n(React Native)",
    "3.5 Integration\n(Web, App, API)",
    "3.6 Sprint Review\n(Supervisor Demo)",
    "3.7 Sprint\nRetrospective",
  ]],
  ["4. Testing", "#fa6800", "#c73500", "#000", [
    "4.1 Unit\nTesting",
    "4.2 API and\nIntegration Testing",
    "4.3 Security\nTesting (OWASP)",
    "4.4 Real-device\nMobile Testing",
    "4.5 Usability Testing\nand UAT (SUS)",
  ]],
  ["5. Release and\nDeployment", "#6d8764", "#3a5431", "#fff", [
    "5.1 Server Set-up\n(Docker, Nginx)",
    "5.2 CI Pipeline\n(GitHub Actions)",
    "5.3 Android and iOS\nTest Builds (Expo)",
    "5.4 Release\nManagement",
    "5.5 Go-Live and\nMonitoring",
  ]],
  ["6. Documentation", "#e1d5e7", "#9673a6", "#000", [
    "6.1 User\nGuide",
    "6.2 Developer\nGuide",
    "6.3 API\nDocumentation",
    "6.4 Technical\nSpecification",
    "6.5 Proposal, Interim\nand Final Reports",
  ]],
  ["7. Scrum\nManagement", "#f5f5f5", "#666666", "#333", [
    "7.1 Backlog\nRefinement",
    "7.2 Trello Sprint\nBoard",
    "7.3 Weekly Supervisor\nMeetings",
    "7.4 Decision\nLog",
    "7.5 Signed Meeting\nLogbook",
  ]],
];

const COL = 180; // distance between phase columns
const LEFT = 30;
const PHASE_W = 150;
const PHASE_H = 40;
const PHASE_Y = 120;
const KID_W = 136;
const KID_GAP = 58; // distance between work-package boxes
const W = LEFT * 2 + COL * (PHASES.length - 1) + PHASE_W + 30;
/** Phases 3 and 4 (index 2 and 3) repeat in every sprint. */
const SPRINT_PHASES = [2, 3];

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

// Project box (level 1) and the bus that feeds every phase.
const centres = PHASES.map((_, i) => LEFT + i * COL + PHASE_W / 2);
const midX = (centres[0] + centres[centres.length - 1]) / 2;
parts.push(`<rect x="${midX - 150}" y="16" width="300" height="52" fill="#66ffff" stroke="#000" stroke-width="1"/>`);
label(midX, 42, "PhotoSathi Web and Mobile\nApplication Project", "root");
parts.push(`<path d="M${midX} 68V92M${centres[0]} 92H${centres[centres.length - 1]}" class="line"/>`);

let bottom = 0;
PHASES.forEach(([name, fill, stroke, text, kids], i) => {
  const x = LEFT + i * COL;
  const cx = centres[i];
  arrow(`M${cx} 92V${PHASE_Y}`);
  parts.push(`<rect x="${x}" y="${PHASE_Y}" width="${PHASE_W}" height="${PHASE_H}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`);
  label(cx, PHASE_Y + PHASE_H / 2, name, "phase", text);

  // Work packages hang off a vertical line near the phase box's left side.
  const spine = x + 18;
  const kidX = x + 30;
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

// Dashed frame: development and testing repeat in each sprint.
const fx = LEFT + SPRINT_PHASES[0] * COL - 10;
const fw = (SPRINT_PHASES[1] - SPRINT_PHASES[0]) * COL + PHASE_W + 20;
const fy = PHASE_Y - 10;
const fh = bottom - fy + 40;
parts.unshift(
  `<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" rx="6" fill="#f4fbf2" stroke="#82b366" stroke-width="1.4" stroke-dasharray="6 4"/>`,
);
label(fx + fw / 2, fy + fh - 16, "Repeated in every sprint (two to three weeks)", "note");

const H = fy + fh + 16;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- PhotoSathi work breakdown structure. Built by docs/diagrams/wbs.mjs; edit that file, not this one. -->
  <title>PhotoSathi work breakdown structure</title>
  <defs>
    <linearGradient id="kid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7f7f7"/><stop offset="1" stop-color="#bdbdbd"/></linearGradient>
    <marker id="head" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#333"/></marker>
    <style>
      text { font-family: Arial, Helvetica, sans-serif; text-anchor: middle; dominant-baseline: middle; }
      .root { font-size: 15px; font-weight: 700; }
      .phase { font-size: 13px; font-weight: 700; }
      .kid { font-size: 11.5px; }
      .note { font-size: 12.5px; font-weight: 700; fill: #3d7a2e; }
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
