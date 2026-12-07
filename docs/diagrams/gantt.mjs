/**
 * Builds PhotoSathi's Gantt chart as SVG files for the project proposal:
 * the full chart (16-gantt.svg) and the same chart split by rows into two
 * halves (16-gantt-part1.svg, 16-gantt-part2.svg) so each fits one page.
 *
 * Rows follow the Work Breakdown Structure phases (wbs.mjs) and their
 * colours. Each task row shows its start, end and length in days beside
 * the bar. The chart also shows:
 *   - week numbers under the months, so a task can be read to the week
 *   - progress on the status date: the part of a bar already done is solid,
 *     the part still planned is pale
 *   - the critical path (red outline): survey, survey-led sprint,
 *     usability evaluation and final report, as described in section 9
 *   - milestones M1 to M10 (diamonds on one row), matching Table 8 of the
 *     proposal, which gives their names
 *   - weekly supervisor meetings (small ticks)
 * Dates for the proposal, interim and final deadlines are planning
 * assumptions until the college confirms them (README section 10). Run:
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

/** Progress is drawn as at this date (the week the proposal is finalised). */
const STATUS = "2026-12-07";

/**
 * Rows:
 *   { phase }                                   a phase heading
 *   { task, start, end, colour, crit? }         a task bar (crit = critical path)
 *   { milestones: [[id, date], ...] }          one row of milestone diamonds
 *   { meetings, start, end }                    weekly supervisor meetings
 */
const ROWS = [
  { phase: "1. Product Backlog" },
  { task: "Analyse business needs and problem", start: "2026-10-28", end: "2026-11-06", colour: C.backlog },
  { task: "Collect requirements and user stories", start: "2026-11-02", end: "2026-11-13", colour: C.backlog },
  { task: "Competitor analysis", start: "2026-11-09", end: "2026-11-22", colour: C.backlog },
  { task: "Estimate cost and time", start: "2026-11-16", end: "2026-11-22", colour: C.backlog },
  { task: "Survey and interview design, ethics forms", start: "2026-12-01", end: "2026-12-10", colour: C.backlog },
  { task: "Survey and interviews run", start: "2026-12-11", end: "2027-01-03", colour: C.backlog, crit: true },
  { task: "Analyse survey and interview results", start: "2027-01-04", end: "2027-01-10", colour: C.backlog, crit: true },
  { task: "Literature review", start: "2026-12-01", end: "2027-01-08", colour: C.backlog },
  { phase: "2. Sprint Backlog" },
  { task: "Sprint planning and Trello board", start: "2026-10-28", end: "2026-11-02", colour: C.sprint },
  { task: "Re-prioritise backlog from survey results", start: "2027-01-08", end: "2027-01-12", colour: C.sprint },
  { phase: "3. System Design" },
  { task: "Database and API design", start: "2026-10-28", end: "2026-11-06", colour: C.design },
  { task: "UI wireframes and booking state machine", start: "2026-11-02", end: "2026-11-13", colour: C.design },
  { task: "Use case, activity and WBS diagrams", start: "2026-11-23", end: "2026-12-04", colour: C.design },
  { phase: "4. Development" },
  { task: "Sprint 1: accounts, profiles, search", start: "2026-10-28", end: "2026-11-09", colour: C.dev },
  { task: "Sprint 2: booking, chat, reviews, payments", start: "2026-11-10", end: "2026-11-23", colour: C.dev },
  { task: "Sprint 3: survey-led changes, mobile on phones", start: "2027-01-11", end: "2027-01-31", colour: C.dev, crit: true },
  { task: "Sprint 4: features agreed with supervisor", start: "2027-02-01", end: "2027-02-21", colour: C.dev },
  { task: "Sprint 5: accessibility and performance", start: "2027-02-22", end: "2027-03-07", colour: C.dev },
  { phase: "5. Testing" },
  { task: "Unit and API tests in CI (every push)", start: "2026-10-28", end: "2027-03-31", colour: C.test },
  { task: "Real-device mobile testing", start: "2027-01-11", end: "2027-01-31", colour: C.test },
  { task: "Security review against OWASP Top 10", start: "2027-02-22", end: "2027-03-07", colour: C.test },
  { task: "Usability testing and SUS survey", start: "2027-03-08", end: "2027-03-26", colour: C.test, crit: true },
  { phase: "6. Deployment" },
  { task: "Server set-up: Docker, Nginx, HTTPS", start: "2027-03-29", end: "2027-04-04", colour: C.deploy },
  { task: "Data migration and go-live", start: "2027-04-05", end: "2027-04-11", colour: C.deploy },
  { phase: "7. Maintenance" },
  { task: "Bug fixes, monitoring, security updates", start: "2027-04-12", end: "2027-04-30", colour: C.maint },
  { phase: "Reports and supervision" },
  { task: "Proposal writing", start: "2026-11-24", end: "2026-12-11", colour: C.report },
  { task: "Interim report writing", start: "2026-12-28", end: "2027-01-15", colour: C.report },
  { task: "Final report writing", start: "2027-03-01", end: "2027-04-30", colour: C.report, crit: true },
  { task: "Viva preparation", start: "2027-05-01", end: "2027-05-14", colour: C.report },
  { meetings: "Weekly supervisor meetings", start: "2026-11-15", end: "2027-05-09" },
  {
    // Names are in Table 8. One row keeps the chart short enough to read
    // on a single landscape page.
    milestones: [
      ["M1", "2026-11-23"], ["M2", "2026-12-04"], ["M3", "2026-12-11"], ["M4", "2027-01-10"],
      ["M5", "2027-01-15"], ["M6", "2027-03-07"], ["M7", "2027-03-26"], ["M8", "2027-04-11"],
      ["M9", "2027-04-30"], ["M10", "2027-05-14"],
    ],
  },
];

const START = new Date("2026-10-26"); // a Monday, so week lines fall on Mondays
const END = new Date("2027-05-24");
const DAY = 86400000;
/** Left-hand table: task name, start, end and days columns. */
const COL = { name: 8, start: 318, end: 392, days: 466 };
const LABEL_W = 500;
/**
 * Narrow enough that a chart printed across a landscape A4 page keeps its
 * text at about 8 pt. The chart is split over two pages by rows, so it
 * does not also have to be short.
 */
const PX_PER_DAY = 2.9;
const ROW_H = 22;
/** The milestone row is taller so its labels can sit above the diamonds. */
const MILESTONE_H = 34;
const TOP = 56; // two header bands: months, then week numbers
const LEGEND_H = 86;
const days = (END - START) / DAY;
const W = LABEL_W + days * PX_PER_DAY + 16;

const x = (iso) => LABEL_W + ((new Date(iso) - START) / DAY) * PX_PER_DAY;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** "28 Oct 26": short enough for the date columns, still shows the year. */
const short = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });
/** Length in calendar days, counting both the first and last day. */
const span = (s, e) => Math.round((new Date(e) - new Date(s)) / DAY) + 1;
/** Milestone labels closer than this (px) are pushed apart. */
const LABEL_GAP = 24;

/**
 * Draw `rows` as one Gantt chart with the shared time axis and legend.
 * @returns the SVG document.
 */
function render(rows, title) {
  const parts = [];
  /** y of the top of each row; the milestone row is taller than the rest. */
  const rowY = [];
  let yAt = TOP;
  for (const r of rows) { rowY.push(yAt); yAt += r.milestones ? MILESTONE_H : ROW_H; }
  const bodyEnd = yAt;
  const H = bodyEnd + LEGEND_H;

  // Header: month band, week-number band, and the left-hand column titles.
  parts.push(
    `<rect x="0" y="${TOP - 48}" width="${LABEL_W}" height="48" fill="#f2f2f2" stroke="#bbbbbb"/>`,
    `<text x="${COL.name}" y="${TOP - 24}" class="head">Task</text>`,
    `<text x="${COL.start}" y="${TOP - 24}" class="head">Start</text>`,
    `<text x="${COL.end}" y="${TOP - 24}" class="head">End</text>`,
    `<text x="${COL.days}" y="${TOP - 24}" class="head">Days</text>`,
  );
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let m = new Date(2026, 9, 1); m < END; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
    const from = Math.max(LABEL_W, x(iso(m)));
    const next = new Date(m.getFullYear(), m.getMonth() + 1, 1);
    const to = Math.min(W - 16, x(iso(next)));
    if (to <= from) continue;
    parts.push(`<rect x="${from}" y="${TOP - 48}" width="${to - from}" height="24" fill="#f2f2f2" stroke="#bbbbbb"/>`);
    if (to - from >= 50) parts.push(`<text x="${(from + to) / 2}" y="${TOP - 36}" class="month">${MONTHS[m.getMonth()]} ${m.getFullYear()}</text>`);
    parts.push(`<line x1="${from}" y1="${TOP - 24}" x2="${from}" y2="${bodyEnd}" stroke="#c8c8c8"/>`);
  }
  let week = 1;
  for (let d = new Date(START); d < END; d = new Date(+d + 7 * DAY), week++) {
    const gx = LABEL_W + ((d - START) / DAY) * PX_PER_DAY;
    const wx = Math.min(gx + 7 * PX_PER_DAY, W - 16);
    parts.push(
      `<rect x="${gx}" y="${TOP - 24}" width="${wx - gx}" height="24" fill="#fafafa" stroke="#dddddd"/>`,
      `<text x="${(gx + wx) / 2}" y="${TOP - 12}" class="week">${week}</text>`,
      `<line x1="${gx}" y1="${TOP}" x2="${gx}" y2="${bodyEnd}" stroke="#eeeeee"/>`,
    );
  }

  rows.forEach((row, i) => {
    const y = rowY[i];
    const mid = y + ROW_H / 2;
    if (i % 2 && !row.phase) parts.push(`<rect x="0" y="${y}" width="${W}" height="${ROW_H}" fill="#000" fill-opacity="0.025"/>`);
    if (row.phase) {
      parts.push(
        `<rect x="0" y="${y}" width="${W}" height="${ROW_H}" fill="#ececec"/>`,
        `<text x="${COL.name}" y="${mid}" class="phase">${esc(row.phase)}</text>`,
      );
    } else if (row.milestones) {
      const dy = y + MILESTONE_H - 11;
      parts.push(`<text x="${COL.name}" y="${y + MILESTONE_H / 2}" class="phase">Milestones M1 to M10 (named in Table 8)</text>`);
      const xs = row.milestones.map(([, date]) => x(date) + PX_PER_DAY / 2);
      row.milestones.forEach(([id], k) => {
        const mx = xs[k];
        // Two milestones a few days apart: move their labels away from each other.
        const anchor = k > 0 && mx - xs[k - 1] < LABEL_GAP ? "start"
          : k < xs.length - 1 && xs[k + 1] - mx < LABEL_GAP ? "end" : "middle";
        const lx = anchor === "start" ? mx - 3 : anchor === "end" ? mx + 3 : mx;
        parts.push(
          `<line x1="${mx}" y1="${TOP}" x2="${mx}" y2="${dy - 7}" stroke="#000" stroke-opacity="0.18" stroke-dasharray="2 3"/>`,
          `<text x="${lx}" y="${y + 9}" class="ms" text-anchor="${anchor}">${id}</text>`,
          `<path d="M${mx} ${dy - 7}L${mx + 7} ${dy}L${mx} ${dy + 7}L${mx - 7} ${dy}z" fill="#111"/>`,
        );
      });
    } else if (row.meetings) {
      parts.push(`<text x="${COL.name + 12}" y="${mid}" class="task">${esc(row.meetings)}</text>`,
        `<text x="${COL.start}" y="${mid}" class="cell">${short(row.start)}</text>`,
        `<text x="${COL.end}" y="${mid}" class="cell">${short(row.end)}</text>`);
      for (let d = new Date(row.start); d <= new Date(row.end); d = new Date(+d + 7 * DAY)) {
        const mx = x(d.toISOString().slice(0, 10)) + PX_PER_DAY / 2;
        parts.push(`<rect x="${mx - 1.5}" y="${mid - 7}" width="3" height="14" fill="#8e7cc3"/>`);
      }
    } else {
      const { task, start, end, colour, crit } = row;
      const bx = x(start);
      const bw = x(end) - bx + PX_PER_DAY;
      // The part of the bar up to the status date is done, the rest planned.
      const doneW = Math.max(0, Math.min(bw, x(STATUS) - bx));
      parts.push(
        `<text x="${COL.name + 12}" y="${mid}" class="task">${esc(task)}</text>`,
        `<text x="${COL.start}" y="${mid}" class="cell">${short(start)}</text>`,
        `<text x="${COL.end}" y="${mid}" class="cell">${short(end)}</text>`,
        `<text x="${COL.days + 22}" y="${mid}" class="cell" text-anchor="end">${span(start, end)}</text>`,
        `<rect x="${bx}" y="${y + 4}" width="${bw}" height="${ROW_H - 8}" rx="2" fill="${colour}" fill-opacity="0.38"/>`,
        doneW ? `<rect x="${bx}" y="${y + 4}" width="${doneW}" height="${ROW_H - 8}" rx="2" fill="${colour}"/>` : "",
        `<rect x="${bx}" y="${y + 4}" width="${bw}" height="${ROW_H - 8}" rx="2" fill="none" stroke="${crit ? "#d00000" : "#555"}" stroke-width="${crit ? 2 : 0.6}"/>`,
      );
    }
  });

  // Status line across the whole chart. Its date is given in the legend,
  // so no label covers the week numbers.
  const sx = x(STATUS);
  parts.push(`<line x1="${sx}" y1="${TOP}" x2="${sx}" y2="${bodyEnd}" stroke="#d00000" stroke-width="1.4" stroke-dasharray="5 3"/>`);

  // Legend under the chart, on three lines so it fits the narrower chart.
  let ly = bodyEnd + 22;
  let lx = COL.name;
  const legend = (svg, text, w) => { parts.push(svg(lx), `<text x="${lx + 26}" y="${ly}" class="cell">${esc(text)}</text>`); lx += w; };
  legend((l) => `<rect x="${l}" y="${ly - 6}" width="20" height="12" rx="2" fill="#82b366"/>`, "Done by status date", 165);
  legend((l) => `<rect x="${l}" y="${ly - 6}" width="20" height="12" rx="2" fill="#82b366" fill-opacity="0.38" stroke="#555" stroke-width="0.6"/>`, "Planned", 95);
  legend((l) => `<rect x="${l}" y="${ly - 6}" width="20" height="12" rx="2" fill="#fff" stroke="#d00000" stroke-width="2"/>`, "Critical path", 120);
  legend((l) => `<path d="M${l + 10} ${ly - 7}L${l + 17} ${ly}L${l + 10} ${ly + 7}L${l + 3} ${ly}z" fill="#111"/>`, "Milestone (Table 8)", 160);
  legend((l) => `<rect x="${l + 8}" y="${ly - 6}" width="3" height="12" fill="#8e7cc3"/>`, "Supervisor meeting", 160);
  legend((l) => `<line x1="${l + 10}" y1="${ly - 8}" x2="${l + 10}" y2="${ly + 8}" stroke="#d00000" stroke-width="1.2" stroke-dasharray="5 3"/>`, `Status date (${short(STATUS)})`, 190);
  ly += 22;
  lx = COL.name;
  const PHASES = [["Product Backlog", C.backlog], ["Sprint Backlog", C.sprint], ["Design", C.design], ["Development", C.dev], ["Testing", C.test], ["Deployment", C.deploy], ["Maintenance", C.maint], ["Reports", C.report]];
  for (const [name, colour] of PHASES) {
    parts.push(`<rect x="${lx}" y="${ly - 6}" width="20" height="12" rx="2" fill="${colour}"/>`, `<text x="${lx + 26}" y="${ly}" class="cell">${name}</text>`);
    lx += 26 + name.length * 7 + 22;
  }
  ly += 22;
  parts.push(`<text x="${COL.name}" y="${ly}" class="cell">Numbers under the months are project weeks. Days count both the first and the last day.</text>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- PhotoSathi Gantt chart. Built by docs/diagrams/gantt.mjs; edit that file, not this one. -->
  <title>${esc(title)}</title>
  <style>
    text { font-family: Arial, Helvetica, sans-serif; dominant-baseline: middle; fill: #111; }
    .head { font-size: 13px; font-weight: 700; }
    .month { font-size: 13px; font-weight: 700; text-anchor: middle; }
    .week { font-size: 10px; fill: #555; text-anchor: middle; }
    .phase { font-size: 13px; font-weight: 700; }
    .task { font-size: 12.5px; }
    .cell { font-size: 11.5px; fill: #333; }
    .ms { font-size: 11px; font-weight: 700; }
  </style>
  <rect width="${W}" height="${H}" fill="#fff"/>
  ${parts.filter(Boolean).join("\n  ")}
  <line x1="${LABEL_W}" y1="${TOP - 48}" x2="${LABEL_W}" y2="${bodyEnd}" stroke="#888"/>
  <line x1="0" y1="${bodyEnd}" x2="${W}" y2="${bodyEnd}" stroke="#bbbbbb"/>
</svg>
`;
}

// The full chart, plus two halves for the proposal: one page cannot hold
// all rows at a readable size, so the rows are split after Development.
const split = ROWS.findIndex((r) => r.phase === "5. Testing");
const CHARTS = {
  "16-gantt.svg": [ROWS, "PhotoSathi Gantt chart"],
  "16-gantt-part1.svg": [ROWS.slice(0, split), "PhotoSathi Gantt chart, part 1: backlog, design and development"],
  "16-gantt-part2.svg": [ROWS.slice(split), "PhotoSathi Gantt chart, part 2: testing, deployment, maintenance, reports and milestones"],
};
for (const [file, [rows, title]] of Object.entries(CHARTS)) {
  const svg = render(rows, title);
  writeFileSync(join(OUT, file), svg);
  console.log(`wrote ${file} (${svg.match(/viewBox="0 0 ([\d.]+ [\d.]+)"/)[1]})`);
}
