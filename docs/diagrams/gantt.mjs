/**
 * Builds PhotoSathi's Gantt chart as an SVG file for the project proposal.
 *
 * Rows follow the Work Breakdown Structure phases (wbs.mjs) and their
 * colours; diamonds are milestones. Dates for the proposal, interim and
 * final deadlines are planning assumptions until the college confirms
 * them (README §10). Run:
 *
 *     node docs/diagrams/gantt.mjs
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));

/** Phase colours, matching the WBS boxes. */
const C = {
  backlog: "#f5b971",
  sprint: "#9e9e9e",
  design: "#7ea6dd",
  dev: "#82b366",
  test: "#fa6800",
  deploy: "#6d8764",
  maint: "#ea6b66",
  report: "#8e7cc3",
};

/**
 * Rows: [label, start, end, colour] for tasks, [label, date] for
 * milestones, or [label] for a phase heading.
 */
const ROWS = [
  ["1. Product Backlog"],
  ["Analyse business needs and problem", "2026-10-28", "2026-11-06", C.backlog],
  ["Competitor analysis", "2026-11-09", "2026-11-22", C.backlog],
  ["Survey and interview design", "2026-12-01", "2026-12-10", C.backlog],
  ["Survey and interviews run", "2026-12-11", "2027-01-10", C.backlog],
  ["Literature review", "2026-12-01", "2027-01-08", C.backlog],
  ["2. Sprint Backlog"],
  ["Sprint planning and Trello board", "2026-10-28", "2026-11-02", C.sprint],
  ["3. System Design"],
  ["Database, API and UI design", "2026-10-28", "2026-11-13", C.design],
  ["Use case and activity diagrams", "2026-11-23", "2026-12-04", C.design],
  ["4. Development"],
  ["Sprints 1-2: MVP (accounts to booking)", "2026-10-28", "2026-11-23", C.dev],
  ["Sprint 3: survey-led changes, mobile on phones", "2027-01-11", "2027-01-31", C.dev],
  ["Sprint 4: Phase 2 features (if approved)", "2027-02-01", "2027-02-21", C.dev],
  ["Sprint 5: accessibility and performance", "2027-02-22", "2027-03-07", C.dev],
  ["5. Testing"],
  ["Unit, API and security tests (ongoing)", "2026-10-28", "2027-03-31", C.test],
  ["Usability testing and SUS survey", "2027-03-08", "2027-03-26", C.test],
  ["6. Deployment"],
  ["Server set-up and go-live", "2027-03-29", "2027-04-11", C.deploy],
  ["7. Maintenance"],
  ["Bug fixes and monitoring", "2027-04-12", "2027-04-30", C.maint],
  ["Reports"],
  ["Proposal writing", "2026-11-24", "2026-12-11", C.report],
  ["Interim report writing", "2026-12-28", "2027-01-15", C.report],
  ["Final report writing", "2027-03-01", "2027-04-30", C.report],
  ["Viva preparation", "2027-05-01", "2027-05-14", C.report],
  ["Milestones"],
  ["Proposal accepted by supervisor", "2026-11-23"],
  ["Proposal submitted", "2026-12-11"],
  ["Interim report submitted", "2027-01-15"],
  ["Final report submitted", "2027-04-30"],
  ["Viva", "2027-05-14"],
];

const START = new Date("2026-10-26"); // a Monday, so week lines fall on Mondays
const END = new Date("2027-05-24");
const DAY = 86400000;
const LABEL_W = 360;
const PX_PER_DAY = 5.6; // wide, so it reads well on a landscape page
const ROW_H = 22;
const TOP = 70;
const days = (END - START) / DAY;
const W = LABEL_W + days * PX_PER_DAY + 20;
const H = TOP + ROWS.length * ROW_H + 40;

const x = (iso) => LABEL_W + ((new Date(iso) - START) / DAY) * PX_PER_DAY;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const parts = [];

// Week grid and month labels.
for (let d = new Date(START); d <= END; d = new Date(+d + 7 * DAY)) {
  const gx = LABEL_W + ((d - START) / DAY) * PX_PER_DAY;
  parts.push(`<line x1="${gx}" y1="${TOP - 8}" x2="${gx}" y2="${H - 30}" stroke="#eeeeee"/>`);
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
for (let m = new Date(2026, 9, 1); m < END; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
  const from = Math.max(LABEL_W, x(m.toISOString().slice(0, 10)));
  const next = new Date(m.getFullYear(), m.getMonth() + 1, 1);
  const to = Math.min(W - 20, x(next.toISOString().slice(0, 10)));
  if (to - from < 60) continue; // too narrow to label (a few days of a month)
  parts.push(
    `<rect x="${from}" y="${TOP - 40}" width="${to - from}" height="24" fill="#f2f2f2" stroke="#bbbbbb"/>`,
    `<text x="${(from + to) / 2}" y="${TOP - 28}" class="month">${MONTHS[m.getMonth()]} ${m.getFullYear()}</text>`,
    `<line x1="${from}" y1="${TOP - 16}" x2="${from}" y2="${H - 30}" stroke="#cccccc"/>`,
  );
}

ROWS.forEach((row, i) => {
  const y = TOP + i * ROW_H;
  const mid = y + ROW_H / 2;
  if (row.length === 1) {
    parts.push(
      `<rect x="0" y="${y}" width="${W}" height="${ROW_H}" fill="#f7f7f7"/>`,
      `<text x="8" y="${mid}" class="phase">${esc(row[0])}</text>`,
    );
  } else if (row.length === 2) {
    const mx = x(row[1]);
    parts.push(
      `<text x="20" y="${mid}" class="task">${esc(row[0])}</text>`,
      `<path d="M${mx} ${mid - 8}L${mx + 8} ${mid}L${mx} ${mid + 8}L${mx - 8} ${mid}z" fill="#000"/>`,
      `<text x="${mx > W - 120 ? mx - 12 : mx + 12}" y="${mid}" class="date" text-anchor="${mx > W - 120 ? "end" : "start"}">${new Date(row[1]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</text>`,
    );
  } else {
    const [label, s, e, colour] = row;
    const bx = x(s);
    const bw = Math.max(4, x(e) - bx + PX_PER_DAY);
    parts.push(
      `<text x="20" y="${mid}" class="task">${esc(label)}</text>`,
      `<rect x="${bx}" y="${y + 5}" width="${bw}" height="${ROW_H - 10}" rx="2" fill="${colour}" stroke="#555" stroke-width="0.6"/>`,
    );
  }
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- PhotoSathi Gantt chart. Built by docs/diagrams/gantt.mjs; edit that file, not this one. -->
  <title>PhotoSathi Gantt chart</title>
  <style>
    text { font-family: Arial, Helvetica, sans-serif; dominant-baseline: middle; fill: #111; }
    .month { font-size: 13px; font-weight: 700; text-anchor: middle; }
    .phase { font-size: 13.5px; font-weight: 700; }
    .task { font-size: 13px; }
    .date { font-size: 12px; fill: #333; }
  </style>
  <rect width="${W}" height="${H}" fill="#fff"/>
  ${parts.join("\n  ")}
  <line x1="${LABEL_W}" y1="${TOP - 16}" x2="${LABEL_W}" y2="${H - 30}" stroke="#888"/>
</svg>
`;
writeFileSync(join(OUT, "16-gantt.svg"), svg);
console.log(`wrote 16-gantt.svg (${Math.round(W)}x${H})`);
