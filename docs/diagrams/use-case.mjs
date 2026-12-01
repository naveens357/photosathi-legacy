/**
 * Builds PhotoSathi's detailed UML use case diagram as an SVG file.
 *
 * Style follows the module's restaurant-system example: white ovals with a
 * black outline, plain sans-serif text, a rectangular system boundary,
 * black stick-figure actors, actor generalization with a hollow triangle,
 * and dashed "includes" / "extends" arrows. Run:
 *
 *     node docs/diagrams/use-case.mjs
 *
 * Layout rule: no line crosses another line or passes through an oval.
 * Each actor's use cases sit in one column on its own side, so its lines
 * fan out without crossing; includes/extends run in the free space between
 * columns; the shared "Login" is reached by lines routed along the top.
 *
 * Actors and use cases match the API's permissions: visitors browse
 * without an account, clients book (CanHire, D-013), creators answer and
 * deliver (D-018), a studio is a creator with a team (D-025), admins work
 * in the Django admin (D-020).
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const W = 1900;
const H = 1400;
const RY = 30;

/** Column centres: client/visitor, shared (included) cases, creator/admin. */
const LX = 560;
const MX = 950;
const RX = 1340;

/** Escape text for SVG. */
const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Use cases: id -> [centre x, centre y, label]. */
const CASES = {
  // Client (signed in).
  login: [LX, 130, "Login"],
  chat: [LX, 215, "Chat with Creator"],
  save: [LX, 300, "Save Creator"],
  book: [LX, 385, "Book Creator"],
  pay: [LX, 470, "Record Payment"],
  project: [LX, 555, "Create Project"],
  confirm: [LX, 640, "Confirm Delivery"],
  review: [LX, 725, "Write Review"],
  // Visitor (no account needed).
  search: [LX, 830, "Search Creators"],
  compare: [LX, 915, "Compare Creators"],
  profileView: [LX, 1000, "View Creator Profile"],
  register: [LX, 1085, "Register"],
  // Shared cases that others include or extend.
  avail: [MX, 420, "Check Availability"],
  team: [MX, 555, "Suggest Team"],
  quote: [MX, 755, "Create Quote / Invoice PDF"],
  link: [MX, 935, "Link to Client Job"],
  verifyEmail: [MX, 1085, "Verify Email"],
  // Creator.
  profile: [RX, 160, "Manage Profile & Portfolio"],
  packages: [RX, 245, "Manage Packages"],
  calendar: [RX, 330, "Manage Availability"],
  respond: [RX, 415, "Respond to Booking"],
  deliver: [RX, 500, "Deliver Work"],
  confirmPay: [RX, 585, "Confirm Payment"],
  insights: [RX, 670, "View Business Insights"],
  crm: [RX, 755, "Manage Clients (CRM)"],
  // Studio (a creator with a team).
  members: [RX, 850, "Manage Studio Team"],
  hire: [RX, 935, "Hire Freelancer"],
  // Admin.
  verify: [RX, 1030, "Verify Creators"],
  reports: [RX, 1115, "Handle Reports"],
  categories: [RX, 1200, "Manage Categories"],
  deactivate: [RX, 1285, "Deactivate Accounts"],
};

/** Horizontal radius of a use case, from its label length. */
const rx = (id) => Math.max(78, CASES[id][2].length * 4.3 + 30);

/** Point on a use case's oval in the direction of (px, py). */
function edge(id, px, py) {
  const [cx, cy] = CASES[id];
  const ux = px - cx;
  const uy = py - cy;
  const s = 1 / Math.hypot(ux / rx(id), uy / RY);
  return [cx + ux * s, cy + uy * s];
}

/** Point on a use case's oval at horizontal offset dx from its centre. */
function edgeAt(id, dx, top) {
  const [cx, cy] = CASES[id];
  const dy = RY * Math.sqrt(1 - (dx / rx(id)) ** 2);
  return [cx + dx, top ? cy - dy : cy + dy];
}

const f = (n) => n.toFixed(1);
const lines = [];
const shapes = [];

/** Path through points; `cls` picks solid association or dashed relation. */
const segs = [];
function path(pts, cls) {
  for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i]]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${f(x)} ${f(y)}`).join("");
  lines.push(`<path d="${d}" class="${cls}"/>`);
}

/** Bold relation label on a white patch. */
function relLabel(x, y, text) {
  const w = text.length * 7.5 + 8;
  lines.push(
    `<rect x="${f(x - w / 2)}" y="${y - 9}" width="${f(w)}" height="18" fill="#fff"/>`,
    `<text x="${x}" y="${y}" class="rel-label">${text}</text>`,
  );
}

/**
 * A stick-figure actor; (x, y) is the shoulder line.
 * @returns key points: hand (where lines start), head top and label bottom.
 */
function actor(x, y, name, side) {
  shapes.push(
    `<g fill="none" stroke="#000" stroke-width="1.6">`,
    `<circle cx="${x}" cy="${y - 22}" r="11"/>`,
    `<path d="M${x} ${y - 11}V${y + 22}M${x - 18} ${y}H${x + 18}M${x} ${y + 22}L${x - 15} ${y + 42}M${x} ${y + 22}L${x + 15} ${y + 42}"/>`,
    `</g>`,
    `<text x="${x}" y="${y + 56}" class="actor">${esc(name)}</text>`,
  );
  return {
    hand: [x + (side === "left" ? 18 : -18), y],
    farHand: [x + (side === "left" ? -18 : 18), y],
    headTop: [x, y - 33],
    labelBottom: [x, y + 66],
  };
}

/** Solid association arrows from an actor's hand to each use case. */
function fan(a, ids) {
  for (const id of ids) path([a.hand, edge(id, ...a.hand)], "assoc");
}

// ---------------------------------------------------------------- actors
const client = actor(90, 430, "Client", "left");
const visitor = actor(90, 960, "Visitor", "left");
const creator = actor(1810, 500, "Creator", "right");
const studio = actor(1810, 895, "Studio", "right");
const admin = actor(1810, 1160, "Admin", "right");

fan(client, ["login", "chat", "save", "book", "pay", "project", "confirm", "review"]);
fan(visitor, ["search", "compare", "profileView", "register"]);
fan(creator, ["profile", "packages", "calendar", "respond", "deliver", "confirmPay", "insights", "crm"]);
fan(studio, ["members", "hire"]);
fan(admin, ["verify", "reports", "categories", "deactivate"]);

// Generalization: a client can do everything a visitor can; a studio can
// do everything a creator can (D-025). Hollow triangle points at the parent.
path([client.labelBottom, visitor.headTop], "gen");
path([studio.headTop, creator.labelBottom], "gen");

// Creators and admins log in too. Their lines run along the top, above
// every other use case, so they cross nothing.
const loginRight = edgeAt("login", 60, true);
path([creator.headTop, [1810, 100], [loginRight[0], 100], loginRight], "assoc");
const loginTop = edgeAt("login", 0, true);
path([admin.farHand, [1870, 1160], [1870, 62], [LX, 62], loginTop], "assoc");

// ------------------------------------------------------ includes/extends
/** Dashed arrow from the side of one use case to the side of another. */
function relation(from, to, label, [lx, ly]) {
  const [fx, fy] = CASES[from];
  const [tx, ty] = CASES[to];
  path([edge(from, tx, ty), edge(to, fx, fy)], "rel");
  relLabel(lx, ly, label);
}

// Booking checks the calendar, and so does the creator accepting
// (check_all_available in bookings/services.py, D-037).
relation("book", "avail", "includes", [755, 390]);
relation("respond", "avail", "includes", [1145, 405]);
// The project team matcher suggests people for each role (D-077).
relation("project", "team", "includes", [755, 543]);
// Quotes and invoices are PDFs made from the CRM (D-079).
relation("crm", "quote", "includes", [1150, 743]);
// A studio may tie a freelancer hire to one of its client jobs (D-025).
relation("link", "hire", "extends", [1145, 923]);
// Sign-up sends a verification link (D-053).
relation("register", "verifyEmail", "includes", [755, 1073]);

/** Short vertical "extends" arrow between two stacked use cases. */
function stackedExtend(from, to) {
  const start = edgeAt(from, 55, true);
  const end = edgeAt(to, 55, false);
  path([start, end], "rel");
  relLabel(LX + 105, (start[1] + end[1]) / 2, "extends");
}
// A review is optional and only possible after delivery is confirmed (D-009).
stackedExtend("review", "confirm");
// Comparing is an optional step while searching (D-035).
stackedExtend("compare", "search");

/**
 * Report any line that passes through a use case it doesn't start or end
 * on, or that crosses another line. The layout rule is zero of each.
 */
function checkLayout() {
  const inside = (id, [x, y]) =>
    ((x - CASES[id][0]) / rx(id)) ** 2 + ((y - CASES[id][1]) / RY) ** 2 < 0.98;
  const cross = ([a, b], [c, d]) => {
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 2;
    if (near(a, c) || near(a, d) || near(b, c) || near(b, d)) return false;
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  };
  let problems = 0;
  segs.forEach((s, i) => {
    for (const id of Object.keys(CASES)) {
      for (let t = 0.02; t < 0.98; t += 0.02) {
        const p = [s[0][0] + (s[1][0] - s[0][0]) * t, s[0][1] + (s[1][1] - s[0][1]) * t];
        if (inside(id, p)) { console.warn("line", JSON.stringify(s.map((q) => q.map(Math.round))), "passes through", id); problems++; break; }
      }
    }
    segs.slice(i + 1).forEach((o, j) => {
      if (cross(s, o)) { console.warn("line", i, "crosses line", i + 1 + j); problems++; }
    });
  });
  console.log(problems ? problems + " layout problems" : "layout check: no crossings");
}

// ------------------------------------------------------------- use cases
for (const id of Object.keys(CASES)) {
  const [x, y, label] = CASES[id];
  shapes.push(
    `<ellipse cx="${x}" cy="${y}" rx="${f(rx(id))}" ry="${RY}" fill="#fff" stroke="#000" stroke-width="1.3"/>`,
    `<text x="${x}" y="${y}" class="uc">${esc(label)}</text>`,
  );
}

checkLayout();

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- PhotoSathi use case diagram. Built by docs/diagrams/use-case.mjs; edit that file, not this one. -->
  <title>PhotoSathi use case diagram</title>
  <defs>
    <marker id="solid" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" fill="#000"/></marker>
    <marker id="open" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M0 0L10 5L0 10" fill="none" stroke="#000" stroke-width="1.2"/></marker>
    <marker id="hollow" viewBox="0 0 12 12" refX="12" refY="6" markerWidth="14" markerHeight="14" orient="auto"><path d="M0 0L12 6L0 12z" fill="#fff" stroke="#000" stroke-width="1"/></marker>
    <style>
      text { font-family: Arial, Helvetica, sans-serif; text-anchor: middle; dominant-baseline: middle; fill: #000; }
      .uc { font-size: 15px; }
      .actor { font-size: 15px; font-weight: 700; }
      .rel-label { font-size: 13px; font-weight: 700; }
      .title { font-family: Calibri, Carlito, "Segoe UI", Arial, sans-serif; font-size: 30px; font-weight: 700; }
      .assoc { fill: none; stroke: #000; stroke-width: 1.2; marker-end: url(#solid); }
      .rel { fill: none; stroke: #000; stroke-width: 1.2; stroke-dasharray: 4 3; marker-end: url(#open); }
      .gen { fill: none; stroke: #000; stroke-width: 1.2; marker-end: url(#hollow); }
    </style>
  </defs>
  <rect width="${W}" height="${H}" fill="#fff"/>
  <text x="${W / 2}" y="28" class="title">Use Case Diagram: PhotoSathi System</text>
  <rect x="330" y="78" width="1250" height="1262" fill="none" stroke="#000" stroke-width="1.3"/>
  ${lines.join("\n  ")}
  ${shapes.join("\n  ")}
</svg>
`;
writeFileSync(join(OUT, "10-use-case.svg"), svg);
console.log("wrote 10-use-case.svg");
