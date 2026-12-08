/**
 * Builds PhotoSathi's entity relationship (ER) diagrams as SVG files, laid
 * out by hand so that no relationship line crosses another and the layout
 * is as symmetric as the schema allows. Run:
 *
 *     node docs/diagrams/er-diagram.mjs
 *     node docs/diagrams/export-png.mjs 18-er-core 19-er-business
 *
 * The tables, keys and relationships come from the planned Django models
 * (backend/<app>/models.py): the core marketplace in 18-er-core and the
 * studio back office in 19-er-business. Crow's foot notation marks each
 * end of a relationship: a bar for one, a circle for zero (optional) and
 * a three-pronged foot for many.
 *
 * Layout of the core diagram, by columns:
 *   c0 | c1   | c2      | c3       | c4
 *   user's satellites | USER | FAVOURITE, BOOKING | CREATOR_PROFILE | creator's satellites
 * The two hubs mirror each other around BOOKING, and BOOKING's own
 * children sit in a row underneath. Every line is orthogonal. Where
 * several lines leave a hub through the same gap, the line that travels
 * furthest down leaves lowest and runs closest to the hub, which is what
 * keeps them from crossing. The script checks every pair of line
 * segments, every label and every box, and stops if anything overlaps.
 * The figures have no caption of their own: the report adds one beneath.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const HEAD = 26; // table name band
const ROW = 17; // one field
const PAD = 6;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Field rows: "type name KEY note". KEY is PK, FK, UK or -. */
const f = (spec) => spec.trim().split("\n").map((line) => {
  const [type, name, key, ...note] = line.trim().split(/\s+/);
  return { type, name, key: key === "-" ? "" : key, note: note.join(" ") };
});

const TABLES = {
  USER: f(`int id PK
    string email UK
    string role - client/creator/admin
    bool email_verified -
    string business_name -`),
  CREATOR_PROFILE: f(`int id PK
    int user_id FK
    string kind - individual/studio
    string district -
    bool offers_photo/video/drone -
    int followers - self-reported
    bool is_verified -`),
  CATEGORY: f(`int id PK
    string name UK
    string slug UK`),
  PACKAGE: f(`int id PK
    int creator_id FK
    int category_id FK
    string title -
    int price_npr -
    string rate_type -`),
  ALBUM: f(`int id PK
    int creator_id FK
    int category_id FK
    string title -`),
  PHOTO: f(`int id PK
    int album_id FK
    string image - WebP
    string caption -`),
  STUDIO_MEMBER: f(`int id PK
    int studio_id FK
    int creator_id FK optional
    string role -
    string status -`),
  FAVOURITE: f(`int id PK
    int user_id FK
    int creator_id FK`),
  BUSY_DATE: f(`int id PK
    int creator_id FK
    date date -`),
  BOOKING: f(`int id PK
    int client_id FK
    int creator_id FK
    int package_id FK
    int for_booking_id FK crew hire
    int project_id FK
    date[] event_dates -
    int agreed_price_npr -
    string status -
    string delivery_link -`),
  PAYMENT: f(`int id PK
    int booking_id FK
    int recorded_by_id FK
    int amount_npr -
    date paid_on -
    datetime confirmed_at -`),
  DELIVERABLE: f(`int id PK
    int booking_id FK
    string title -
    string status -`),
  REVIEW: f(`int id PK
    int booking_id FK one per booking
    int creator_id FK
    int client_id FK
    int rating - 1 to 5
    string comment -
    string reply -`),
  CONVERSATION: f(`int id PK
    int client_id FK
    int creator_id FK`),
  MESSAGE: f(`int id PK
    int conversation_id FK
    int sender_id FK
    string body -
    bool is_read -`),
  PROJECT: f(`int id PK
    int owner_id FK
    string title -
    date shoot_date -
    int budget_npr -
    string status -`),
  PROJECT_MESSAGE: f(`int id PK
    int project_id FK
    int sender_id FK
    string body -`),
  REPORT: f(`int id PK
    int reporter_id FK
    int creator_id FK
    string reason -
    string status -`),
  NOTIFICATION: f(`int id PK
    int user_id FK
    string text -
    bool is_read -`),
  // Studio back office (business app). CREATOR_PROFILE and BOOKING appear
  // again there, cut down to the keys the back office uses.
  STUDIO: f(`int id PK
    string kind - studio`),
  BOOKING_REF: f(`int id PK`),
  MEMBER: f(`int id PK
    int studio_id FK
    string role -`),
  CLIENT: f(`int id PK
    int owner_id FK
    int user_id FK optional
    string name -
    string phone -`),
  JOB: f(`int id PK
    int owner_id FK
    int client_id FK
    int booking_id FK optional, 1:1
    date[] event_dates -
    int price_npr -
    string status -`),
  ASSIGNMENT: f(`int id PK
    int job_id FK
    int member_id FK
    string role -
    int fee_npr -`),
  TASK: f(`int id PK
    int owner_id FK
    int job_id FK
    int assignee_id FK
    string title -
    date due_date -`),
  TRANSACTION: f(`int id PK
    int owner_id FK
    int job_id FK
    string kind - income/expense
    int amount_npr -`),
  DOCUMENT: f(`int id PK
    int owner_id FK
    int client_id FK
    int job_id FK
    string kind - quote/invoice
    json items -`),
  STOCK_ITEM: f(`int id PK
    int owner_id FK
    string name -
    int quantity -`),
};
/** Names shown on the boxes where the key differs (shared tables in the business diagram). */
const TITLE = { STUDIO: "CREATOR_PROFILE", BOOKING_REF: "BOOKING", MEMBER: "STUDIO_MEMBER" };

/** A box for `name` with its top-left corner at (x, y) and width w. */
function box(name, x, y, w) {
  const h = HEAD + TABLES[name].length * ROW + PAD;
  return { name, x, y, w, h, r: x + w, b: y + h, cx: x + w / 2, cy: y + h / 2 };
}

/**
 * Draws one diagram.
 * rels: [a, b, ends, label, points, labelSpec] where ends is a Mermaid-style
 * cardinality pair such as "||--o{" (a's end, then b's end), points run
 * from a's edge to b's edge, and labelSpec = { seg, t, side } says which
 * segment carries the label and where along it.
 */
function render(file, title, boxes, rels, W, H) {
  const parts = [];
  const segs = []; // [x1, y1, x2, y2, rel index]
  const labels = []; // label rectangles, for the overlap check
  const B = Object.fromEntries(boxes.map((b) => [b.name, b]));

  // Boxes.
  for (const b of boxes) {
    parts.push(
      `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="4" fill="#fff" stroke="#2b2f36" stroke-width="1.3"/>`,
      `<path d="M${b.x} ${b.y + HEAD}H${b.r}" stroke="#2b2f36" stroke-width="1"/>`,
      `<path d="M${b.x + 1} ${b.y + HEAD - 0.5}V${b.y + 4}Q${b.x + 1} ${b.y + 1} ${b.x + 4} ${b.y + 1}H${b.r - 4}Q${b.r - 1} ${b.y + 1} ${b.r - 1} ${b.y + 4}V${b.y + HEAD - 0.5}z" fill="#e6eaf0"/>`,
      `<text x="${b.cx}" y="${b.y + HEAD / 2 + 1}" class="title">${esc(TITLE[b.name] || b.name)}</text>`,
    );
    TABLES[b.name].forEach((fld, i) => {
      const y = b.y + HEAD + 3 + i * ROW + ROW / 2;
      const name = fld.note ? `${fld.name} (${fld.note})` : fld.name;
      parts.push(
        fld.key ? `<text x="${b.x + 7}" y="${y}" class="key">${fld.key}</text>` : "",
        `<text x="${b.x + 32}" y="${y}" class="${fld.key === "PK" ? "pk" : "field"}">${esc(name)}</text>`,
        `<text x="${b.r - 7}" y="${y}" class="type">${esc(fld.type)}</text>`,
      );
      if (name.length * 6.1 + 32 + fld.type.length * 6 + 14 > b.w) throw new Error(`${b.name}.${fld.name} does not fit its box`);
    });
  }

  // Relationship lines with crow's foot ends.
  rels.forEach(([a, b, ends, label, pts, spec], ri) => {
    const [ea, eb] = ends.split("--");
    parts.push(`<path d="M${pts.map((p) => p.join(" ")).join("L")}" class="rel"/>`);
    for (let i = 0; i < pts.length - 1; i++) segs.push([...pts[i], ...pts[i + 1], ri]);
    parts.push(end(pts[0], pts[1], ea), end(pts[pts.length - 1], pts[pts.length - 2], eb));
    // Label on the chosen segment, horizontal or turned to run along a vertical line.
    const [p, q] = [pts[spec.seg], pts[spec.seg + 1]];
    const lx = p[0] + (q[0] - p[0]) * spec.t;
    const ly = p[1] + (q[1] - p[1]) * spec.t;
    const w = label.length * 5.6 + 6;
    const vertical = p[0] === q[0] && !spec.beside;
    // Short vertical links between stacked tables carry their label beside the line.
    const rect = spec.beside ? [lx + 5, ly - 6.5, lx + 5 + w, ly + 6.5]
      : vertical ? [lx - 6.5, ly - w / 2, lx + 6.5, ly + w / 2] : [lx - w / 2, ly - 6.5, lx + w / 2, ly + 6.5];
    labels.push([...rect, ri, label]);
    if (spec.beside) parts.push(`<text x="${lx + 7}" y="${ly + 0.5}" class="label" text-anchor="start" style="text-anchor:start">${esc(label)}</text>`);
    else parts.push(vertical
      ? `<g transform="translate(${lx} ${ly}) rotate(-90)"><rect x="${-w / 2}" y="-6.5" width="${w}" height="13" fill="#fff"/><text x="0" y="0.5" class="label">${esc(label)}</text></g>`
      : `<rect x="${rect[0]}" y="${rect[1]}" width="${w}" height="13" fill="#fff"/><text x="${lx}" y="${ly + 0.5}" class="label">${esc(label)}</text>`);
  });

  check(title, boxes, rels, segs, labels, B);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- ${esc(title)}. Built by docs/diagrams/er-diagram.mjs; edit that file, not this one. -->
  <title>${esc(title)}</title>
  <style>
    text { font-family: Arial, Helvetica, sans-serif; dominant-baseline: middle; fill: #1f2329; }
    .title { font-size: 12.5px; font-weight: 700; text-anchor: middle; letter-spacing: 0.3px; }
    .pk { font-size: 11px; font-weight: 700; }
    .field { font-size: 11px; }
    .key { font-size: 9px; font-weight: 700; fill: #5b6470; }
    .type { font-size: 10px; fill: #6b7280; text-anchor: end; font-style: italic; }
    .label { font-size: 9.5px; font-style: italic; fill: #3d4450; text-anchor: middle; }
    .rel { fill: none; stroke: #3d4450; stroke-width: 1.2; }
    .mark { fill: none; stroke: #3d4450; stroke-width: 1.2; }
  </style>
  <rect width="${W}" height="${H}" fill="#fff"/>
  ${parts.filter(Boolean).join("\n  ")}
</svg>
`;
  writeFileSync(join(OUT, file), svg);
  console.log(`wrote ${file} (${W}x${H}), ${rels.length} relationships, no crossings`);
}

/**
 * Crow's foot marks at a line end. `at` is on the box edge, `next` the
 * next point along the line. Token: || one, |o or o| zero or one,
 * }o or o{ zero or many, }| or |{ one or many.
 */
function end(at, next, token) {
  const dx = Math.sign(next[0] - at[0]);
  const dy = Math.sign(next[1] - at[1]);
  const along = (d) => [at[0] + dx * d, at[1] + dy * d];
  const cross = (d, half) => { const [x, y] = along(d); return `M${x - dy * half} ${y - dx * half}L${x + dy * half} ${y + dx * half}`; };
  const many = /[{}]/.test(token);
  const zero = /o/.test(token);
  let d = "";
  if (many) {
    const [x, y] = along(12);
    d += `M${x} ${y}L${at[0] - dy * 6} ${at[1] - dx * 6}M${x} ${y}L${at[0]} ${at[1]}M${x} ${y}L${at[0] + dy * 6} ${at[1] + dx * 6}`;
  } else {
    d += cross(6, 6);
  }
  if (zero) {
    const [x, y] = along(many ? 19 : 15);
    return `<path d="${d}" class="mark"/><circle cx="${x}" cy="${y}" r="3.6" fill="#fff" class="mark"/>`;
  }
  d += cross(many ? 16 : 11, 6);
  return `<path d="${d}" class="mark"/>`;
}

/** Stops the build if lines cross, a line passes through a box, or a label overlaps anything. */
function check(title, boxes, rels, segs, labels, B) {
  const problems = [];
  const between = (v, a, b) => v > Math.min(a, b) + 0.01 && v < Math.max(a, b) - 0.01;
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const [ax1, ay1, ax2, ay2, ra] = segs[i];
      const [bx1, by1, bx2, by2, rb] = segs[j];
      if (ra === rb) continue;
      const aV = ax1 === ax2;
      const bV = bx1 === bx2;
      if (aV !== bV) {
        const [v, h] = aV ? [segs[i], segs[j]] : [segs[j], segs[i]];
        if (between(v[0], h[0], h[2]) && between(h[1], v[1], v[3])) problems.push(`${rels[ra][3]} crosses ${rels[rb][3]}`);
      } else if (aV && ax1 === bx1 && Math.max(Math.min(ay1, ay2), Math.min(by1, by2)) < Math.min(Math.max(ay1, ay2), Math.max(by1, by2))) {
        problems.push(`${rels[ra][3]} overlaps ${rels[rb][3]}`);
      } else if (!aV && ay1 === by1 && Math.max(Math.min(ax1, ax2), Math.min(bx1, bx2)) < Math.min(Math.max(ax1, ax2), Math.max(bx1, bx2))) {
        problems.push(`${rels[ra][3]} overlaps ${rels[rb][3]}`);
      }
    }
  }
  for (const [x1, y1, x2, y2, ri] of segs) {
    for (const b of boxes) {
      const inside = (x, y) => x > b.x + 0.5 && x < b.r - 0.5 && y > b.y + 0.5 && y < b.b - 0.5;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      if (inside(mx, my) || (x1 === x2 ? between(x1, b.x, b.r) && Math.max(Math.min(y1, y2), b.y) < Math.min(Math.max(y1, y2), b.b) - 0.5 && !(Math.min(y1, y2) >= b.b - 0.5 || Math.max(y1, y2) <= b.y + 0.5)
        : between(y1, b.y, b.b) && Math.max(Math.min(x1, x2), b.x) < Math.min(Math.max(x1, x2), b.r) - 0.5 && !(Math.min(x1, x2) >= b.r - 0.5 || Math.max(x1, x2) <= b.x + 0.5))) {
        problems.push(`${rels[ri][3]} runs through ${b.name}`);
      }
    }
  }
  const hit = (r, x1, y1, x2, y2) => r[0] < Math.max(x1, x2) && r[2] > Math.min(x1, x2) && r[1] < Math.max(y1, y2) && r[3] > Math.min(y1, y2);
  for (const l of labels) {
    for (const b of boxes) if (hit(l, b.x, b.y, b.r, b.b)) problems.push(`label "${l[5]}" overlaps ${b.name}`);
    for (const s of segs) if (s[4] !== l[4] && hit(l, s[0] - 0.5, s[1] - 0.5, s[2] + 0.5, s[3] + 0.5)) problems.push(`label "${l[5]}" overlaps line ${rels[s[4]][3]}`);
    for (const o of labels) if (o !== l && hit(l, o[0], o[1], o[2], o[3])) problems.push(`label "${l[5]}" overlaps label "${o[5]}"`);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.x < b.r + 10 && b.x < a.r + 10 && a.y < b.b + 10 && b.y < a.b + 10) problems.push(`${a.name} and ${b.name} are too close`);
    }
  }
  if (problems.length) throw new Error(`${title}:\n  ${[...new Set(problems)].join("\n  ")}`);
}

// ------------------------------------------------------------------ core marketplace

{
  const GAP = 84;
  const widths = [226, 262, 244, 262, 226];
  const X = [];
  widths.reduce((x, w, i) => { X[i] = x; return x + w + GAP; }, 24);
  const top = 56;
  const U = box("USER", X[1], top, widths[1]);
  const C = box("CREATOR_PROFILE", X[3], top, widths[3]);
  const F = box("FAVOURITE", X[2], top, widths[2]);
  const NT = box("NOTIFICATION", X[0], top, widths[0]);
  const BD = box("BUSY_DATE", X[4], top, widths[4]);
  const rowB = 196;
  const RP = box("REPORT", X[0], rowB, widths[0]);
  const SM = box("STUDIO_MEMBER", X[4], rowB, widths[4]);
  const rowC = 344;
  const CV = box("CONVERSATION", X[0], rowC, widths[0]);
  const AL = box("ALBUM", X[4], rowC, widths[4]);
  const rowD = 470;
  const MS = box("MESSAGE", X[0], rowD, widths[0]);
  const PH = box("PHOTO", X[4], rowD, widths[4]);
  const mid = 246;
  const BK = box("BOOKING", X[2], mid, widths[2]);
  const PR = box("PROJECT", X[1], mid, widths[1]);
  const PK = box("PACKAGE", X[3], mid, widths[3]);
  const low = 420;
  const PM = box("PROJECT_MESSAGE", X[1], low, widths[1]);
  const CA = box("CATEGORY", X[3], low, widths[3]);
  const kids = 638;
  const DL = box("DELIVERABLE", X[1], kids, widths[1]);
  const PY = box("PAYMENT", X[2], kids, widths[2]);
  const RV = box("REVIEW", X[3], kids, widths[3]);
  const boxes = [U, C, F, NT, BD, RP, SM, CV, AL, MS, PH, BK, PR, PK, PM, CA, DL, PY, RV];

  // Lanes in the outer gaps: the deeper the target, the lower the exit and the closer the lane.
  const L = { near: U.x - 18, far: U.x - 38 };
  const R = { near: C.r + 18, mid: C.r + 38, far: C.r + 58 };
  const arch = top - 28;
  const bus = 612;
  const rels = [
    ["USER", "CREATOR_PROFILE", "||--o|", "has", [[U.cx, U.y], [U.cx, arch], [C.cx, arch], [C.cx, C.y]], { seg: 1, t: 0.5 }],
    ["USER", "FAVOURITE", "||--o{", "saves", [[U.r, F.cy], [F.x, F.cy]], { seg: 0, t: 0.5 }],
    ["CREATOR_PROFILE", "FAVOURITE", "||--o{", "saved as", [[C.x, F.cy], [F.r, F.cy]], { seg: 0, t: 0.5 }],
    ["USER", "BOOKING", "||--o{", "books as client", [[U.r, U.y + 104], [BK.x + 34, U.y + 104], [BK.x + 34, BK.y]], { seg: 0, t: 0.42 }],
    ["CREATOR_PROFILE", "BOOKING", "||--o{", "is booked", [[C.x, U.y + 104], [BK.r - 34, U.y + 104], [BK.r - 34, BK.y]], { seg: 1, t: 0.52 }],
    ["PROJECT", "BOOKING", "|o--o{", "groups", [[PR.r, BK.y + 48], [BK.x, BK.y + 48]], { seg: 0, t: 0.5 }],
    ["PACKAGE", "BOOKING", "|o--o{", "chosen in", [[PK.x, BK.y + 48], [BK.r, BK.y + 48]], { seg: 0, t: 0.5 }],
    ["BOOKING", "BOOKING", "|o--o{", "hires crew for", [[BK.r, BK.y + 132], [BK.r + 36, BK.y + 132], [BK.r + 36, BK.y + 178], [BK.r, BK.y + 178]], { seg: 1, t: 0.5 }],
    ["USER", "PROJECT", "||--o{", "owns", [[U.cx, U.b], [U.cx, PR.y]], { seg: 0, t: 0.5, beside: true }],
    ["PROJECT", "PROJECT_MESSAGE", "||--o{", "group chat", [[PR.cx, PR.b], [PR.cx, PM.y]], { seg: 0, t: 0.5, beside: true }],
    ["CREATOR_PROFILE", "PACKAGE", "||--o{", "offers", [[C.cx, C.b], [C.cx, PK.y]], { seg: 0, t: 0.5, beside: true }],
    ["CATEGORY", "PACKAGE", "|o--o{", "classifies", [[CA.cx, CA.y], [CA.cx, PK.b]], { seg: 0, t: 0.5, beside: true }],
    ["USER", "NOTIFICATION", "||--o{", "receives", [[U.x, NT.y + 46], [NT.r, NT.y + 46]], { seg: 0, t: 0.5 }],
    ["USER", "REPORT", "||--o{", "files", [[U.x, U.y + 76], [L.far, U.y + 76], [L.far, RP.cy], [RP.r, RP.cy]], { seg: 1, t: 0.5 }],
    ["USER", "CONVERSATION", "||--o{", "takes part in", [[U.x, U.y + 100], [L.near, U.y + 100], [L.near, CV.cy], [CV.r, CV.cy]], { seg: 1, t: 0.55 }],
    ["CONVERSATION", "MESSAGE", "||--o{", "contains", [[CV.cx, CV.b], [CV.cx, MS.y]], { seg: 0, t: 0.5, beside: true }],
    ["CREATOR_PROFILE", "BUSY_DATE", "||--o{", "blocks", [[C.r, BD.y + 46], [BD.x, BD.y + 46]], { seg: 0, t: 0.5 }],
    ["CREATOR_PROFILE", "STUDIO_MEMBER", "||--o{", "team of", [[C.r, C.y + 72], [R.far, C.y + 72], [R.far, SM.cy], [SM.x, SM.cy]], { seg: 1, t: 0.5 }],
    ["CREATOR_PROFILE", "ALBUM", "||--o{", "owns", [[C.r, C.y + 96], [R.mid, C.y + 96], [R.mid, AL.cy], [AL.x, AL.cy]], { seg: 1, t: 0.62 }],
    ["CREATOR_PROFILE", "CATEGORY", "}o--o{", "specialises in", [[C.r, C.y + 120], [R.near, C.y + 120], [R.near, CA.cy], [CA.r, CA.cy]], { seg: 1, t: 0.5 }],
    ["ALBUM", "PHOTO", "||--o{", "contains", [[AL.cx, AL.b], [AL.cx, PH.y]], { seg: 0, t: 0.5, beside: true }],
    ["BOOKING", "PAYMENT", "||--o{", "has", [[BK.cx, BK.b], [BK.cx, PY.y]], { seg: 0, t: 0.5, beside: true }],
    ["BOOKING", "DELIVERABLE", "||--o{", "has", [[BK.x + 40, BK.b], [BK.x + 40, bus], [DL.cx, bus], [DL.cx, DL.y]], { seg: 1, t: 0.5 }],
    ["BOOKING", "REVIEW", "||--o|", "reviewed by", [[BK.r - 40, BK.b], [BK.r - 40, bus], [RV.cx, bus], [RV.cx, RV.y]], { seg: 1, t: 0.5 }],
  ];
  const W = X[4] + widths[4] + 24;
  const H = Math.max(...boxes.map((b) => b.b)) + 24;
  render("18-er-core.svg", "PhotoSathi ER diagram: core marketplace", boxes, rels, W, H);
}

// ------------------------------------------------------------------ studio back office

{
  const GAP = 96;
  const w = 250;
  const X = [24, 24 + (w + GAP), 24 + 2 * (w + GAP), 24 + 3 * (w + GAP)];
  const top = 60;
  const BKR = box("BOOKING_REF", X[1], top + 20, w);
  const CP = box("STUDIO", X[2], top, w);
  const ST = box("STOCK_ITEM", X[3], top, w);
  const rowB = 230;
  const CL = box("CLIENT", X[0], rowB, w);
  const JB = box("JOB", X[1], rowB, w);
  const AS = box("ASSIGNMENT", X[2], rowB, w);
  const MB = box("MEMBER", X[3], rowB, w);
  const rowC = 462;
  const DC = box("DOCUMENT", X[0], rowC, w);
  const TR = box("TRANSACTION", X[1], rowC, w);
  const TK = box("TASK", X[2], rowC, w);
  const boxes = [BKR, CP, ST, CL, JB, AS, MB, DC, TR, TK];
  const arch = top - 30;
  const rels = [
    ["STUDIO", "CLIENT", "||--o{", "keeps", [[CP.cx - 40, CP.y], [CP.cx - 40, arch], [CL.cx, arch], [CL.cx, CL.y]], { seg: 1, t: 0.5 }],
    ["STUDIO", "STOCK_ITEM", "||--o{", "owns", [[CP.r, ST.y + 34], [ST.x, ST.y + 34]], { seg: 0, t: 0.5 }],
    ["STUDIO", "JOB", "||--o{", "runs", [[CP.x + 40, CP.b], [CP.x + 40, CP.b + 48], [JB.r - 40, CP.b + 48], [JB.r - 40, JB.y]], { seg: 1, t: 0.5 }],
    ["STUDIO", "MEMBER", "||--o{", "employs", [[CP.r - 40, CP.b], [CP.r - 40, CP.b + 48], [MB.cx, CP.b + 48], [MB.cx, MB.y]], { seg: 1, t: 0.5 }],
    ["BOOKING_REF", "JOB", "|o--o|", "becomes", [[BKR.cx - 40, BKR.b], [BKR.cx - 40, JB.y]], { seg: 0, t: 0.5, beside: true }],
    ["CLIENT", "JOB", "||--o{", "orders", [[CL.r, CL.y + 46], [JB.x, CL.y + 46]], { seg: 0, t: 0.5 }],
    ["JOB", "ASSIGNMENT", "||--o{", "staffed by", [[JB.r, AS.y + 46], [AS.x, AS.y + 46]], { seg: 0, t: 0.5 }],
    ["MEMBER", "ASSIGNMENT", "||--o{", "works on", [[MB.x, AS.y + 46], [AS.r, AS.y + 46]], { seg: 0, t: 0.5 }],
    ["CLIENT", "DOCUMENT", "||--o{", "receives", [[CL.cx, CL.b], [CL.cx, DC.y]], { seg: 0, t: 0.5, beside: true }],
    ["JOB", "DOCUMENT", "|o--o{", "billed by", [[JB.x, JB.y + 128], [JB.x - 30, JB.y + 128], [JB.x - 30, DC.cy], [DC.r, DC.cy]], { seg: 1, t: 0.5 }],
    ["JOB", "TRANSACTION", "||--o{", "money for", [[JB.cx, JB.b], [JB.cx, TR.y]], { seg: 0, t: 0.5, beside: true }],
    ["JOB", "TASK", "||--o{", "has", [[JB.r, JB.y + 128], [JB.r + 30, JB.y + 128], [JB.r + 30, TK.cy], [TK.x, TK.cy]], { seg: 1, t: 0.5 }],
    ["MEMBER", "TASK", "|o--o{", "assigned", [[MB.cx, MB.b], [MB.cx, TK.cy], [TK.r, TK.cy]], { seg: 0, t: 0.5 }],
  ];
  const W = X[3] + w + 24;
  const H = Math.max(...boxes.map((b) => b.b)) + 24;
  render("19-er-business.svg", "PhotoSathi ER diagram: studio back office", boxes, rels, W, H);
}
