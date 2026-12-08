/**
 * Builds PhotoSathi's Gantt chart as SVG files for the project proposal:
 * the full chart (16-gantt.svg) and the same chart split by rows into two
 * halves (16-gantt-part1.svg, 16-gantt-part2.svg) so each fits one page.
 *
 * Rows follow the seven Scrum phases of the Work Breakdown Structure
 * (wbs.mjs) and their colours. Each task row shows its start, end, length
 * in days and the people it needs (resource allocation). The chart also
 * shows:
 *   - week numbers under the months, so a task can be read to the week
 *   - task dependencies: an arrow from the end of a task to the task that
 *     cannot begin until it finishes
 *   - progress on the status date: the part of a bar already done is solid,
 *     the part still planned is pale
 *   - the critical path (red outline): survey, survey-led backlog,
 *     Sprints 4 and 5, usability evaluation and final report, as in section 8
 *   - development milestones M1 to M9 (diamonds on one row), matching the milestone
 *     table of the proposal, which gives their names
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
  design: "#7ea6dd",
  dev: "#82b366",
  test: "#fa6800",
  deploy: "#6d8764",
  docs: "#9673a6",
  scrum: "#9e9e9e",
};

/** Progress is drawn as at this date (the week the proposal is finalised). */
const STATUS = "2026-12-07";

/**
 * Who works on a task (resource allocation). The developer is the only
 * full-time resource, so his tasks overlap only when one of them is light.
 */
const WHO = { D: "Developer", S: "Supervisors", R: "Survey respondents", U: "Test users" };

/**
 * Rows:
 *   { phase }                                         a phase heading
 *   { id, task, start, end, colour, who, crit?, after? }
 *       a task bar. crit = on the critical path. after = ids of tasks
 *       that must finish first (finish-to-start dependencies).
 *   { meetings, start, end, who }                     weekly supervisor meetings
 *   { milestones: [[id, date], ...] }                 one row of milestone diamonds
 */
const ROWS = [
  { phase: "1. Initiation and Product Backlog" },
  { id: "charter", task: "Project charter and scope", start: "2026-10-28", end: "2026-11-02", colour: C.backlog, who: "D S" },
  { id: "reqs", task: "Requirements and user stories", start: "2026-11-03", end: "2026-11-13", colour: C.backlog, who: "D", after: ["charter"] },
  { id: "compet", task: "Competitor analysis", start: "2026-11-09", end: "2026-11-22", colour: C.backlog, who: "D" },
  { id: "estimate", task: "Risk, cost and time estimation", start: "2026-11-16", end: "2026-11-22", colour: C.backlog, who: "D" },
  { id: "surveyDesign", task: "Survey and interview design, ethics", start: "2026-12-01", end: "2026-12-10", colour: C.backlog, who: "D S" },
  { id: "survey", task: "Survey and interviews run", start: "2026-12-11", end: "2027-01-03", colour: C.backlog, who: "D R", crit: true, after: ["surveyDesign"] },
  { id: "analyse", task: "Analyse survey and interview results", start: "2027-01-04", end: "2027-01-10", colour: C.backlog, who: "D", crit: true, after: ["survey"] },
  { id: "reprioritise", task: "Re-prioritise backlog from results", start: "2027-01-11", end: "2027-01-12", colour: C.backlog, who: "D S", crit: true, after: ["analyse"] },
  { id: "litReview", task: "Literature review", start: "2026-12-01", end: "2027-01-08", colour: C.backlog, who: "D" },
  { phase: "2. Sprint 0: Design" },
  { id: "dbApi", task: "Database schema and API design", start: "2026-10-28", end: "2026-11-06", colour: C.design, who: "D" },
  { id: "ui", task: "UI/UX wireframes, booking states", start: "2026-11-02", end: "2026-11-13", colour: C.design, who: "D" },
  { id: "uml", task: "UML diagrams and architecture", start: "2026-11-23", end: "2026-12-04", colour: C.design, who: "D" },
  { phase: "3. Development Sprints 1 to 5" },
  { id: "s1", task: "Sprint 1: core marketplace, mobile app", start: "2026-10-28", end: "2026-11-01", colour: C.dev, who: "D" },
  { id: "s2", task: "Sprint 2: influencers, assistant, CRM", start: "2026-11-02", end: "2026-11-23", colour: C.dev, who: "D S", after: ["s1"] },
  { id: "s3", task: "Sprint 3: security, accessibility, evals", start: "2026-11-24", end: "2026-12-20", colour: C.dev, who: "D S", after: ["s2"] },
  { id: "s4", task: "Sprint 4: survey changes, real phones", start: "2027-01-13", end: "2027-02-07", colour: C.dev, who: "D S", crit: true, after: ["reprioritise"] },
  { id: "s5", task: "Sprint 5: agreed features, end-to-end tests", start: "2027-02-08", end: "2027-03-07", colour: C.dev, who: "D S", crit: true, after: ["s4"] },
  { phase: "4. Testing" },
  { id: "ci", task: "Unit and API tests in CI (every push)", start: "2026-10-28", end: "2027-03-31", colour: C.test, who: "D" },
  { id: "device", task: "Real-device mobile testing", start: "2027-01-13", end: "2027-02-07", colour: C.test, who: "D" },
  { id: "security", task: "Security review and attack tests", start: "2026-11-24", end: "2026-12-20", colour: C.test, who: "D" },
  { id: "uat", task: "Beta release, usability testing and UAT", start: "2027-03-08", end: "2027-03-26", colour: C.test, who: "D U", crit: true, after: ["s5"] },
  { phase: "5. Release and Deployment" },
  { id: "server", task: "Server set-up: Docker, Nginx, HTTPS", start: "2027-03-29", end: "2027-04-04", colour: C.deploy, who: "D", after: ["uat"] },
  { id: "golive", task: "Test builds (Expo) and go-live", start: "2027-04-05", end: "2027-04-11", colour: C.deploy, who: "D", after: ["server"] },
  { id: "monitor", task: "Monitoring and bug fixes", start: "2027-04-12", end: "2027-04-30", colour: C.deploy, who: "D", after: ["golive"] },
  { phase: "6. Documentation" },
  { id: "proposal", task: "Proposal writing", start: "2026-11-24", end: "2026-12-11", colour: C.docs, who: "D S" },
  { id: "interim", task: "Interim report writing", start: "2026-12-28", end: "2027-01-15", colour: C.docs, who: "D S" },
  { id: "guides", task: "User guide, developer guide, API docs", start: "2027-03-15", end: "2027-04-11", colour: C.docs, who: "D" },
  { id: "final", task: "Final report writing", start: "2027-03-27", end: "2027-04-30", colour: C.docs, who: "D S", crit: true, after: ["uat"] },
  { id: "viva", task: "Viva preparation", start: "2027-05-01", end: "2027-05-14", colour: C.docs, who: "D", after: ["final"] },
  { phase: "7. Scrum Management" },
  { meetings: "Weekly supervisor meetings (sprint review)", start: "2026-11-15", end: "2027-05-09", who: "D S" },
  {
    // Names are in the milestone table. One row keeps the chart short
    // enough to read on a landscape page.
    milestones: [
      ["M1", "2026-11-01"], ["M2", "2026-11-23"], ["M3", "2026-12-20"], ["M4", "2027-01-12"],
      ["M5", "2027-02-07"], ["M6", "2027-03-07"], ["M7", "2027-03-26"], ["M8", "2027-04-11"],
      ["M9", "2027-04-30"],
    ],
  },
];

const START = new Date("2026-10-26"); // a Monday, so week lines fall on Mondays
const END = new Date("2027-05-24");
const DAY = 86400000;
/** Left-hand table: task name, start, end, days and resource columns. */
const COL = { name: 8, start: 300, end: 372, days: 444, who: 482 };
const LABEL_W = 524;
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
const LEGEND_H = 112;
const days = (END - START) / DAY;
const W = LABEL_W + days * PX_PER_DAY + 16;

const x = (iso) => LABEL_W + ((new Date(iso) - START) / DAY) * PX_PER_DAY;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** "28 Oct 26": short enough for the date columns, still shows the year. */
const short = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });
/** Length in calendar days, counting both the first and last day. */
const span = (s, e) => Math.round((new Date(e) - new Date(s)) / DAY) + 1;
/** Project week of a date: week 1 starts on Monday 26 October 2026. */
const weekOf = (iso) => Math.floor((new Date(iso) - START) / DAY / 7) + 1;
/** Milestone labels closer than this (px) are pushed apart. */
const LABEL_GAP = 24;

/**
 * Draw `rows` as one Gantt chart with the shared time axis and legend.
 * @returns the SVG document.
 */
function render(rows, title) {
  const parts = [];
  const arrows = [];
  /** y of the top of each row; the milestone row is taller than the rest. */
  const rowY = [];
  let yAt = TOP;
  for (const r of rows) { rowY.push(yAt); yAt += r.milestones ? MILESTONE_H : ROW_H; }
  const bodyEnd = yAt;
  const H = bodyEnd + LEGEND_H;
  /** Where each task's bar is, for drawing dependency arrows. */
  const bars = new Map();

  // Header: month band, week-number band, and the left-hand column titles.
  parts.push(
    `<rect x="0" y="${TOP - 48}" width="${LABEL_W}" height="48" fill="#f2f2f2" stroke="#bbbbbb"/>`,
    `<text x="${COL.name}" y="${TOP - 24}" class="head">Task</text>`,
    `<text x="${COL.start}" y="${TOP - 24}" class="head">Start</text>`,
    `<text x="${COL.end}" y="${TOP - 24}" class="head">End</text>`,
    `<text x="${COL.days}" y="${TOP - 24}" class="head">Days</text>`,
    `<text x="${COL.who}" y="${TOP - 24}" class="head">Who</text>`,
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
      parts.push(`<text x="${COL.name}" y="${y + MILESTONE_H / 2}" class="phase">Development milestones M1 to M9 (named in the milestone table)</text>`);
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
        `<text x="${COL.end}" y="${mid}" class="cell">${short(row.end)}</text>`,
        `<text x="${COL.who}" y="${mid}" class="cell">${row.who}</text>`);
      for (let d = new Date(row.start); d <= new Date(row.end); d = new Date(+d + 7 * DAY)) {
        const mx = x(d.toISOString().slice(0, 10)) + PX_PER_DAY / 2;
        parts.push(`<rect x="${mx - 1.5}" y="${mid - 7}" width="3" height="14" fill="#9673a6"/>`);
      }
    } else {
      const { id, task, start, end, colour, crit, who } = row;
      const bx = x(start);
      const bw = x(end) - bx + PX_PER_DAY;
      bars.set(id, { x1: bx, x2: bx + bw, mid });
      // The part of the bar up to the status date is done, the rest planned.
      const doneW = Math.max(0, Math.min(bw, x(STATUS) - bx));
      parts.push(
        `<text x="${COL.name + 12}" y="${mid}" class="task">${esc(task)}</text>`,
        `<text x="${COL.start}" y="${mid}" class="cell">${short(start)}</text>`,
        `<text x="${COL.end}" y="${mid}" class="cell">${short(end)}</text>`,
        `<text x="${COL.days + 22}" y="${mid}" class="cell" text-anchor="end">${span(start, end)}</text>`,
        `<text x="${COL.who}" y="${mid}" class="cell">${who}</text>`,
        `<rect x="${bx}" y="${y + 4}" width="${bw}" height="${ROW_H - 8}" rx="2" fill="${colour}" fill-opacity="0.38"/>`,
        doneW ? `<rect x="${bx}" y="${y + 4}" width="${doneW}" height="${ROW_H - 8}" rx="2" fill="${colour}"/>` : "",
        `<rect x="${bx}" y="${y + 4}" width="${bw}" height="${ROW_H - 8}" rx="2" fill="none" stroke="${crit ? "#d00000" : "#555"}" stroke-width="${crit ? 2 : 0.6}"/>`,
      );
    }
  });

  // Dependency arrows (finish to start) between tasks on this chart. A link
  // whose two tasks are on different halves is drawn only on the full chart.
  for (const row of rows) {
    for (const dep of row.after || []) {
      const from = bars.get(dep);
      const to = bars.get(row.id);
      if (!from || !to) continue;
      const elbow = from.x2 + 5;
      // The successor's bar edge nearest the predecessor (its top or bottom).
      const edgeY = to.mid > from.mid ? to.mid - 7 : to.mid + 7;
      const d = to.x1 - elbow >= 6
        // Room before the successor starts: go down, then across to its start.
        ? `M${from.x2} ${from.mid}H${elbow}V${to.mid}H${to.x1}`
        // It starts straight after: drop onto the top of its bar.
        : `M${from.x2} ${from.mid}H${elbow}V${edgeY}`;
      arrows.push(`<path d="${d}" class="dep"/>`);
    }
  }

  // Status line across the whole chart. Its date is given in the legend,
  // so no label covers the week numbers.
  const sx = x(STATUS);
  parts.push(`<line x1="${sx}" y1="${TOP}" x2="${sx}" y2="${bodyEnd}" stroke="#d00000" stroke-width="1.4" stroke-dasharray="5 3"/>`);

  // Legend under the chart.
  let ly = bodyEnd + 22;
  let lx = COL.name;
  const legend = (svg, text, w) => { parts.push(svg(lx), `<text x="${lx + 26}" y="${ly}" class="cell">${esc(text)}</text>`); lx += w; };
  legend((l) => `<rect x="${l}" y="${ly - 6}" width="20" height="12" rx="2" fill="#82b366"/>`, "Done by status date", 165);
  legend((l) => `<rect x="${l}" y="${ly - 6}" width="20" height="12" rx="2" fill="#82b366" fill-opacity="0.38" stroke="#555" stroke-width="0.6"/>`, "Planned", 95);
  legend((l) => `<rect x="${l}" y="${ly - 6}" width="20" height="12" rx="2" fill="#fff" stroke="#d00000" stroke-width="2"/>`, "Critical path", 120);
  legend((l) => `<path d="M${l} ${ly - 4}H${l + 10}V${ly + 4}H${l + 20}" class="dep"/>`, "Dependency (finish to start)", 220);
  legend((l) => `<path d="M${l + 10} ${ly - 7}L${l + 17} ${ly}L${l + 10} ${ly + 7}L${l + 3} ${ly}z" fill="#111"/>`, "Milestone", 110);
  legend((l) => `<rect x="${l + 8}" y="${ly - 6}" width="3" height="12" fill="#9673a6"/>`, "Supervisor meeting", 160);
  legend((l) => `<line x1="${l + 10}" y1="${ly - 8}" x2="${l + 10}" y2="${ly + 8}" stroke="#d00000" stroke-width="1.2" stroke-dasharray="5 3"/>`, `Status date (${short(STATUS)})`, 0);
  ly += 22;
  lx = COL.name;
  const PHASES = [["Initiation and Backlog", C.backlog], ["Design", C.design], ["Development", C.dev], ["Testing", C.test], ["Release", C.deploy], ["Documentation", C.docs], ["Scrum", C.scrum]];
  for (const [name, colour] of PHASES) {
    parts.push(`<rect x="${lx}" y="${ly - 6}" width="20" height="12" rx="2" fill="${colour}"/>`, `<text x="${lx + 26}" y="${ly}" class="cell">${name}</text>`);
    lx += 26 + name.length * 7 + 22;
  }
  ly += 22;
  parts.push(`<text x="${COL.name}" y="${ly}" class="cell">Who (resource allocation): ${Object.entries(WHO).map(([k, v]) => `${k} = ${v}`).join(", ")}. The developer is the only full-time resource.</text>`);
  ly += 20;
  parts.push(`<text x="${COL.name}" y="${ly}" class="cell">Numbers under the months are project weeks (week 1 starts Monday 26 October 2026). Days count the first and the last day.</text>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- PhotoSathi Gantt chart. Built by docs/diagrams/gantt.mjs; edit that file, not this one. -->
  <title>${esc(title)}</title>
  <defs>
    <marker id="dep" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#1f4e79"/></marker>
  </defs>
  <style>
    text { font-family: Arial, Helvetica, sans-serif; dominant-baseline: middle; fill: #111; }
    .head { font-size: 13px; font-weight: 700; }
    .month { font-size: 13px; font-weight: 700; text-anchor: middle; }
    .week { font-size: 10px; fill: #555; text-anchor: middle; }
    .phase { font-size: 13px; font-weight: 700; }
    .task { font-size: 12.5px; }
    .cell { font-size: 11.5px; fill: #333; }
    .ms { font-size: 11px; font-weight: 700; }
    .dep { fill: none; stroke: #1f4e79; stroke-width: 1.2; marker-end: url(#dep); }
  </style>
  <rect width="${W}" height="${H}" fill="#fff"/>
  ${parts.filter(Boolean).join("\n  ")}
  ${arrows.join("\n  ")}
  <line x1="${LABEL_W}" y1="${TOP - 48}" x2="${LABEL_W}" y2="${bodyEnd}" stroke="#888"/>
  <line x1="0" y1="${bodyEnd}" x2="${W}" y2="${bodyEnd}" stroke="#bbbbbb"/>
</svg>
`;
}

// The full chart, plus two halves for the proposal: one page cannot hold
// all rows at a readable size, so the rows are split after Development.
const split = ROWS.findIndex((r) => r.phase === "4. Testing");
const CHARTS = {
  "16-gantt.svg": [ROWS, "PhotoSathi Gantt chart"],
  "16-gantt-part1.svg": [ROWS.slice(0, split), "PhotoSathi Gantt chart, part 1: initiation, design and development sprints"],
  "16-gantt-part2.svg": [ROWS.slice(split), "PhotoSathi Gantt chart, part 2: testing, release, documentation, Scrum management and milestones"],
};
for (const [file, [rows, title]] of Object.entries(CHARTS)) {
  const svg = render(rows, title);
  writeFileSync(join(OUT, file), svg);
  console.log(`wrote ${file} (${svg.match(/viewBox="0 0 ([\d.]+ [\d.]+)"/)[1]})`);
}
// Week numbers for the proposal's milestone table.
for (const [id, date] of ROWS.at(-1).milestones) console.log(`${id} ${date} week ${weekOf(date)}`);
