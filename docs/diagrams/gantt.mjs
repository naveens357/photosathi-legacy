/**
 * Builds PhotoSathi's Gantt chart (16-gantt.svg) from the shared WBS data
 * (wbs-data.mjs), so every bar carries the same ID and dates as its WBS
 * work package and the milestones match the proposal milestone table. Run:
 *
 *     node docs/diagrams/gantt.mjs
 *     SCALE=3.125 node docs/diagrams/export-png.mjs 16-gantt   (300 DPI PNG)
 *
 * Layout follows desktop scheduling tools (Microsoft Project, Primavera
 * P6): a task table on the left, the timeline on the right, and:
 *   - a sprint band (Initiation, Sprint 0 to 5, Beta and UAT, Release,
 *     Viva preparation), months and project weeks across the top
 *   - a milestone lane with diamonds M1 to M7, and the labelled status line
 *   - every WBS level 2 group (1.1 to 1.10) as a thick bracketed summary bar, and
 *     every work package as a rounded bar in its phase colour
 *   - thin orthogonal finish-to-start dependency arrows
 *   - the critical path as a red outline
 *   - college deadlines as hollow diamonds at the end of their bars
 *   - weekly sprint reviews as ticks on their own row
 *   - a compact Who column (resource allocation) and a legend
 * The axis runs to week 26 so the viva preparation (1.9.6) fits; the
 * development work ends in week 24.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EPICS, MILESTONES, PACKAGES, SPRINTS, START, STATUS } from "./wbs-data.mjs";

const OUT = dirname(fileURLToPath(import.meta.url));
const DAY = 86400000;
const WHO = { D: "Developer", S: "Supervisors", R: "Survey respondents", U: "Test users" };
/** End of the axis: the Monday after week 26, so viva preparation fits. */
const END = "2027-05-10";

/** One colour per phase (WBS level 2). */
const COLOUR = {
  "1.1": "#f39c4a", // initiation: orange
  "1.2": "#9b7fd1", // Sprint 0 design: purple
  "1.3": "#3d8fe0", // accounts epic: blue
  "1.4": "#20a99a", // discovery epic: teal
  "1.5": "#4fb35a", // communication epic: green
  "1.6": "#e3b929", // studios epic: yellow
  "1.7": "#e0607a", // quality assurance: rose
  "1.8": "#6f849a", // deployment: slate
  "1.9": "#b07a4f", // documentation: brown
  "1.10": "#a3a3a3", // Scrum management: grey
};
const CRIT = "#c62828";
const STATUS_COLOUR = "#1565c0";
const INK = "#1f2329";
const MUTED = "#5f6670";

/** Left-hand table columns (x of each column's left edge). */
const COL = { id: 14, task: 62, start: 318, end: 386, days: 470, who: 482 };
const LABEL_W = 516;
const PX_PER_DAY = 3.1;
const ROW_H = 22;
const LANE_H = 40; // milestone lane: labels above, diamonds below
const BAND = { sprint: 32, month: 22, week: 20 };
const HEAD_TOP = 8;
const TOP = HEAD_TOP + BAND.sprint + BAND.month + BAND.week;
const days = (new Date(END) - new Date(START)) / DAY;
const W = Math.round(LABEL_W + days * PX_PER_DAY + 18);

const x = (iso) => LABEL_W + ((new Date(iso) - new Date(START)) / DAY) * PX_PER_DAY;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** "9 Nov 26": short enough for the date columns, still shows the year. */
const short = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });
const dayMonth = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
/** Length in calendar days, counting both the first and last day. */
const span = (s, e) => Math.round((new Date(e) - new Date(s)) / DAY) + 1;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Sprint band labels, two lines each so narrow sprints stay readable. */
const BAND_LABEL = {
  "Initiation": ["Initiation and", "product backlog"],
  "Beta and UAT": ["Beta", "and UAT"],
  "Release and reports": ["Release and", "reports"],
  "Viva": ["Viva", "prep"],
};

/** Rows in WBS order: { epic } heading with a summary bar, then { wp } bars. */
const ROWS = EPICS.flatMap((epic) => [{ epic }, ...epic.packages.map((wp) => ({ wp, epicId: epic.id }))]);
const laneTop = TOP;
const rowsTop = TOP + LANE_H;
const bodyEnd = rowsTop + ROWS.length * ROW_H;

const back = []; // shading and grid, drawn first
const parts = [];
const arrows = [];
const front = []; // milestones and status line, drawn last
const bars = new Map();

// Sprint bands: header cells, and alternate shaded columns through the body.
const bandTop = HEAD_TOP;
SPRINTS.forEach(([name, s, e], i) => {
  const bx = x(s);
  const bw = Math.min(x(e) + PX_PER_DAY, x(END)) - bx;
  if (bw <= 0) return;
  const shaded = i % 2 === 0;
  back.push(
    `<rect x="${bx}" y="${bandTop}" width="${bw}" height="${BAND.sprint}" fill="${shaded ? "#e9edf2" : "#f7f9fb"}" stroke="#c3cad3" stroke-width="0.8"/>`,
    `<rect x="${bx}" y="${TOP}" width="${bw}" height="${bodyEnd - TOP}" fill="${shaded ? "#f3f5f8" : "#ffffff"}"/>`,
  );
  const [l1, l2] = BAND_LABEL[name] || ["Sprint", name.replace("Sprint ", "")];
  const numbered = !BAND_LABEL[name];
  back.push(
    `<text x="${bx + bw / 2}" y="${bandTop + 11}" class="band">${esc(l1)}</text>`,
    `<text x="${bx + bw / 2}" y="${bandTop + 24}" class="${numbered ? "bandNo" : "band"}">${esc(l2)}</text>`,
  );
});

// Months and project weeks.
const monthTop = HEAD_TOP + BAND.sprint;
const weekTop = monthTop + BAND.month;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
for (let m = new Date(2026, 10, 1); m < new Date(END); m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
  const from = Math.max(LABEL_W, x(iso(m)));
  const to = Math.min(x(END), x(iso(new Date(m.getFullYear(), m.getMonth() + 1, 1))));
  if (to <= from) continue;
  back.push(`<rect x="${from}" y="${monthTop}" width="${to - from}" height="${BAND.month}" fill="#fff" stroke="#c3cad3" stroke-width="0.8"/>`);
  if (to - from >= 50) back.push(`<text x="${(from + to) / 2}" y="${monthTop + 11}" class="month">${MONTHS[m.getMonth()]} ${m.getFullYear()}</text>`);
}
let week = 1;
for (let d = new Date(START); d < new Date(END); d = new Date(+d + 7 * DAY), week++) {
  const gx = x(iso(d));
  const wx = Math.min(gx + 7 * PX_PER_DAY, x(END));
  back.push(
    `<rect x="${gx}" y="${weekTop}" width="${wx - gx}" height="${BAND.week}" fill="#fff" stroke="#d5dae0" stroke-width="0.6"/>`,
    `<text x="${(gx + wx) / 2}" y="${weekTop + 10}" class="week">${week}</text>`,
    `<line x1="${gx}" y1="${TOP}" x2="${gx}" y2="${bodyEnd}" stroke="#dfe3e8" stroke-width="0.7"/>`,
  );
}

// Column titles over the three header bands.
back.push(`<rect x="0" y="${HEAD_TOP}" width="${LABEL_W}" height="${TOP - HEAD_TOP}" fill="#e9edf2" stroke="#c3cad3" stroke-width="0.8"/>`);
for (const [key, text, anchor] of [["id", "ID", "start"], ["task", "Task (WBS work package)", "start"], ["start", "Start", "start"], ["end", "Finish", "start"], ["days", "Days", "end"], ["who", "Who", "start"]]) {
  back.push(`<text x="${COL[key]}" y="${TOP - 15}" class="head" text-anchor="${anchor}">${text}</text>`);
}

// Milestone lane: title on the left, diamonds and labels on the timeline.
back.push(`<rect x="0" y="${laneTop}" width="${W}" height="${LANE_H}" fill="#fbfbfd"/>`);
parts.push(
  `<path d="M${COL.id + 6} ${laneTop + LANE_H / 2 - 6}L${COL.id + 12} ${laneTop + LANE_H / 2}L${COL.id + 6} ${laneTop + LANE_H / 2 + 6}L${COL.id} ${laneTop + LANE_H / 2}z" fill="${INK}"/>`,
  `<text x="${COL.task}" y="${laneTop + LANE_H / 2}" class="epic">Milestones 1 to 7</text>`,
);
for (const m of MILESTONES) {
  const mx = x(m.date) + PX_PER_DAY / 2;
  const dy = laneTop + 28;
  back.push(`<line x1="${mx}" y1="${dy + 7}" x2="${mx}" y2="${bodyEnd}" stroke="${INK}" stroke-opacity="0.22" stroke-dasharray="2 3"/>`);
  front.push(
    `<text x="${mx}" y="${laneTop + 10}" class="ms">${m.id}</text>`,
    `<path d="M${mx} ${dy - 7}L${mx + 7} ${dy}L${mx} ${dy + 7}L${mx - 7} ${dy}z" fill="${INK}"/>`,
  );
}

ROWS.forEach((row, i) => {
  const y = rowsTop + i * ROW_H;
  const mid = y + ROW_H / 2;
  if (row.epic) {
    const { epic } = row;
    const c = COLOUR[epic.id];
    const s = epic.packages.map((p) => p.start).sort()[0];
    const e = epic.packages.map((p) => p.end).sort().at(-1);
    const sx = x(s);
    const ex = Math.min(x(e) + PX_PER_DAY, x(END));
    back.push(
      `<rect x="0" y="${y}" width="${LABEL_W}" height="${ROW_H}" fill="${c}" fill-opacity="0.16"/>`,
      `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#b7bec7" stroke-width="0.8"/>`,
    );
    parts.push(
      `<rect x="${COL.id}" y="${mid - 6}" width="12" height="12" rx="2.5" fill="${c}"/>`,
      `<text x="${COL.id + 20}" y="${mid}" class="epic">${esc(epic.id)}  ${esc(epic.gantt || epic.name)}</text>`,
      `<text x="${COL.start}" y="${mid}" class="cellB">${short(s)}</text>`,
      `<text x="${COL.end}" y="${mid}" class="cellB">${short(e)}</text>`,
      `<text x="${COL.days}" y="${mid}" class="cellB" text-anchor="end">${span(s, e)}</text>`,
      // Thick bracketed summary bar spanning the epic.
      `<path d="M${sx} ${mid + 7}V${mid - 5}H${ex}V${mid + 7}L${ex - 5} ${mid + 2}H${sx + 5}z" fill="${INK}"/>`,
    );
  } else {
    const { wp, epicId } = row;
    if (i % 2) back.push(`<rect x="0" y="${y}" width="${W}" height="${ROW_H}" fill="#000" fill-opacity="0.025"/>`);
    const bx = x(wp.start);
    const bw = Math.min(x(wp.end) + PX_PER_DAY, x(END)) - bx;
    bars.set(wp.id, { x1: bx, x2: bx + bw, mid });
    parts.push(
      `<text x="${COL.id}" y="${mid}" class="cell">${esc(wp.id)}</text>`,
      `<text x="${COL.task}" y="${mid}" class="task">${esc(wp.name)}</text>`,
      `<text x="${COL.start}" y="${mid}" class="cell">${short(wp.start)}</text>`,
      `<text x="${COL.end}" y="${mid}" class="cell">${short(wp.end)}</text>`,
      `<text x="${COL.days}" y="${mid}" class="cell" text-anchor="end">${span(wp.start, wp.end)}</text>`,
      `<text x="${COL.who}" y="${mid}" class="cell">${wp.who}</text>`,
    );
    if (wp.weekly) {
      // Weekly sprint reviews: one tick per meeting.
      for (let d = new Date(wp.start); d <= new Date(wp.end) && d < new Date(END); d = new Date(+d + 7 * DAY)) {
        const mx = x(iso(d)) + PX_PER_DAY / 2;
        parts.push(`<rect x="${mx - 1.6}" y="${mid - 6.5}" width="3.2" height="13" rx="1.2" fill="${COLOUR[epicId]}" stroke="${INK}" stroke-width="0.5"/>`);
      }
    } else {
      parts.push(`<rect x="${bx}" y="${y + 4.5}" width="${bw}" height="${ROW_H - 9}" rx="3.5" fill="${COLOUR[epicId]}" stroke="${wp.crit ? CRIT : INK}" stroke-width="${wp.crit ? 2.2 : 0.4}" stroke-opacity="${wp.crit ? 1 : 0.6}"/>`);
    }
    if (wp.deadline) {
      // Hollow diamond on the due date, labelled on whichever side has room.
      // Drawn last, with a white halo, so dependency arrows pass behind the label.
      const dx = bx + bw;
      const label = `${wp.deadline} ${dayMonth(wp.end)}`;
      const right = dx + 12 + label.length * 5.7 < x(END);
      front.push(
        `<path d="M${dx} ${mid - 7}L${dx + 7} ${mid}L${dx} ${mid + 7}L${dx - 7} ${mid}z" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`,
        `<text x="${right ? dx + 12 : bx - 10}" y="${mid}" class="note" text-anchor="${right ? "start" : "end"}">${esc(label)}</text>`,
      );
    }
  }
});

// Finish-to-start arrows: out of the predecessor's end, down, into the successor.
for (const row of ROWS) {
  if (!row.wp) continue;
  for (const dep of row.wp.after || []) {
    const from = bars.get(dep);
    const to = bars.get(row.wp.id);
    if (!from || !to) continue;
    const elbow = from.x2 + 4;
    const edgeY = to.mid > from.mid ? to.mid - 6.5 : to.mid + 6.5;
    const d = to.x1 - elbow >= 6
      ? `M${from.x2} ${from.mid}H${elbow}V${to.mid}H${to.x1 - 1}`
      : `M${from.x2} ${from.mid}H${elbow}V${edgeY}`;
    arrows.push(`<path d="${d}" class="dep"/>`);
  }
}

// Status line, labelled just under the chart body, where no milestone or
// bar can sit (M1 falls two weeks before the status date, in the lane).
const sx = x(STATUS);
front.push(
  `<line x1="${sx}" y1="${laneTop}" x2="${sx}" y2="${bodyEnd + 4}" stroke="${STATUS_COLOUR}" stroke-width="1.6" stroke-dasharray="6 4"/>`,
  `<rect x="${sx - 50}" y="${bodyEnd + 4}" width="100" height="16" rx="3" fill="${STATUS_COLOUR}"/>`,
  `<text x="${sx}" y="${bodyEnd + 12}" class="statusTag">Status 20 Dec 2026</text>`,
);

// Legend.
const legend = [];
let ly = bodyEnd + 40;
let lx = COL.id;
const item = (svg, text, w) => { legend.push(svg(lx), `<text x="${lx + 30}" y="${ly}" class="cell">${esc(text)}</text>`); lx += w; };
item((l) => `<rect x="${l}" y="${ly - 6}" width="24" height="12" rx="3" fill="#cfd6de" stroke="${CRIT}" stroke-width="2.2"/>`, "Critical path", 128);
item((l) => `<path d="M${l} ${ly + 5}V${ly - 5}H${l + 24}V${ly + 5}L${l + 19} ${ly}H${l + 5}z" fill="${INK}"/>`, "Group summary", 128);
item((l) => `<path d="M${l + 1} ${ly - 4}H${l + 12}V${ly + 4}H${l + 23}" class="dep"/>`, "Finish-to-start dependency", 206);
item((l) => `<path d="M${l + 12} ${ly - 7}L${l + 19} ${ly}L${l + 12} ${ly + 7}L${l + 5} ${ly}z" fill="${INK}"/>`, "Milestone", 104);
item((l) => `<path d="M${l + 12} ${ly - 7}L${l + 19} ${ly}L${l + 12} ${ly + 7}L${l + 5} ${ly}z" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`, "College deadline", 146);
item((l) => `<rect x="${l + 10}" y="${ly - 6.5}" width="3.2" height="13" rx="1.2" fill="${COLOUR["1.10"]}" stroke="${INK}" stroke-width="0.5"/>`, "Weekly sprint review", 170);
item((l) => `<line x1="${l + 12}" y1="${ly - 8}" x2="${l + 12}" y2="${ly + 8}" stroke="${STATUS_COLOUR}" stroke-width="1.6" stroke-dasharray="6 4"/>`, "Status date", 0);
ly += 28;
lx = COL.id;
for (const epic of EPICS) {
  const name = `${epic.id} ${epic.gantt || epic.name}`;
  const w = 30 + name.length * 6 + 22;
  if (lx + w > W - 10) { lx = COL.id; ly += 22; }
  legend.push(`<rect x="${lx}" y="${ly - 6}" width="24" height="12" rx="3" fill="${COLOUR[epic.id]}"/>`, `<text x="${lx + 30}" y="${ly}" class="cell">${esc(name)}</text>`);
  lx += w;
}
// Milestone names in three columns.
ly += 30;
legend.push(`<text x="${COL.id}" y="${ly}" class="cellB">Milestones</text>`);
ly += 20;
const colW = (W - COL.id * 2) / 3;
MILESTONES.forEach((m, k) => {
  const cx = COL.id + (k % 3) * colW;
  const cy = ly + Math.floor(k / 3) * 19;
  legend.push(`<text x="${cx}" y="${cy}" class="cell"><tspan class="cellB">${m.id}</tspan>  ${esc(dayMonth(m.date))}: ${esc(m.name)}</text>`);
});
ly += 3 * 19 + 10;
legend.push(`<text x="${COL.id}" y="${ly}" class="small">Week 1 starts Monday 9 November 2026. Days count the first and last day. Who: ${Object.entries(WHO).map(([k, v]) => `${k} = ${v}`).join(", ")}.</text>`);
const H = ly + 18;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- PhotoSathi Gantt chart. Built by docs/diagrams/gantt.mjs from wbs-data.mjs; edit those, not this file. -->
  <title>PhotoSathi Gantt chart</title>
  <defs>
    <marker id="dep" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#4a5059"/></marker>
  </defs>
  <style>
    text { font-family: "Segoe UI", Arial, Helvetica, sans-serif; dominant-baseline: middle; fill: ${INK}; }
    .head { font-size: 12.5px; font-weight: 700; }
    .band { font-size: 10.5px; text-anchor: middle; fill: ${MUTED}; }
    .bandNo { font-size: 12px; font-weight: 700; text-anchor: middle; }
    .month { font-size: 12px; font-weight: 700; text-anchor: middle; }
    .week { font-size: 10px; text-anchor: middle; fill: ${MUTED}; }
    .epic { font-size: 12.5px; font-weight: 700; }
    .task { font-size: 12px; }
    .cell { font-size: 11.5px; }
    .cellB { font-size: 11.5px; font-weight: 700; }
    .small { font-size: 11px; fill: ${MUTED}; }
    .note { font-size: 10.5px; font-weight: 700; stroke: #fff; stroke-width: 3.5px; paint-order: stroke; stroke-linejoin: round; }
    .ms { font-size: 11px; font-weight: 700; text-anchor: middle; }
    .statusTag { font-size: 10px; font-weight: 700; fill: #fff; text-anchor: middle; }
    .dep { fill: none; stroke: #4a5059; stroke-width: 0.9; marker-end: url(#dep); }
  </style>
  <rect width="${W}" height="${H}" fill="#fff"/>
  ${back.join("\n  ")}
  ${parts.join("\n  ")}
  ${arrows.join("\n  ")}
  ${front.join("\n  ")}
  <line x1="${LABEL_W}" y1="${HEAD_TOP}" x2="${LABEL_W}" y2="${bodyEnd}" stroke="#8e98a3" stroke-width="1"/>
  <line x1="0" y1="${rowsTop}" x2="${W}" y2="${rowsTop}" stroke="#8e98a3" stroke-width="0.8"/>
  <line x1="0" y1="${bodyEnd}" x2="${W}" y2="${bodyEnd}" stroke="#8e98a3" stroke-width="1"/>
  ${legend.join("\n  ")}
</svg>
`;
writeFileSync(join(OUT, "16-gantt.svg"), svg);
console.log(`wrote 16-gantt.svg (${W}x${H})`);

// Sanity checks: predecessors finish before successors start, bars on the axis.
const byId = new Map(PACKAGES.map((p) => [p.id, p]));
for (const p of PACKAGES) {
  if (p.end < p.start || p.start < START || p.end >= END) throw new Error(`${p.id} has bad dates`);
  for (const a of p.after || []) {
    const pre = byId.get(a);
    if (!pre) throw new Error(`${p.id} depends on unknown ${a}`);
    if (pre.end >= p.start) throw new Error(`${p.id} starts before ${a} finishes`);
  }
}
console.log(`checked ${PACKAGES.length} work packages`);
