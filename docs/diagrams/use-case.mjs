/**
 * Builds PhotoSathi's detailed UML use case diagram as an SVG file.
 *
 * Style follows the module's restaurant-system example: white ovals with a
 * black outline, plain sans-serif text, a rectangular system boundary,
 * black stick-figure actors, generalization with a hollow triangle, and
 * dashed "includes" / "extends" arrows. Run:
 *
 *     node docs/diagrams/use-case.mjs
 *
 * Generalization is used at three levels, so shared behaviour is drawn
 * once instead of repeated for each actor:
 *   - Registered User is a Visitor: anyone signed in can still search and
 *     compare. Client, Creator and Admin are Registered Users, so all of
 *     them log in and chat through the one Registered User link.
 *   - Studio and Influencer are Creators. A studio is a creator with a
 *     team (D-025). An influencer is a creator offering content creation
 *     with social links and follower counts (D-043, D-070, D-073). Both
 *     inherit every creator use case.
 *   - Login with Email and Login with Google are kinds of Login (use case
 *     generalization), matching the two sign-in methods (D-013).
 *
 * Layout rule: no line crosses another line or passes through an oval.
 * Each actor's use cases sit in one column on its own side, so its lines
 * fan out without crossing. Login, Chat, the login methods and the cases
 * that others include or extend sit in the middle column. Registered User
 * stands above the boundary, and every actor generalization joins one
 * branch above it, so the hierarchy reads top-down.
 *
 * Actors and use cases match the API's permissions: visitors browse
 * without an account, clients book (CanHire, D-013), creators answer and
 * deliver (D-018), admins work in the Django admin (D-020).
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const W = 1900;
const H = 1500;
const RY = 30;

/** Column centres: left actors' cases, shared middle cases, right actors' cases. */
const LX = 560;
const MX = 950;
const RX = 1340;
/** System boundary; the actor hierarchy sits above it. */
const BOX = { x: 330, y: 210, w: 1250, h: 1250 };
/** The branch that every actor generalization joins, and its left spine. */
const BUS_Y = 60;
const SPINE_X = 40;

/** Escape text for SVG. */
const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Use cases: id -> [centre x, centre y, label]. */
const CASES = {
  // Visitor (no account needed).
  search: [LX, 260, "Search Creators"],
  compare: [LX, 345, "Compare Creators"],
  profileView: [LX, 430, "View Creator Profile"],
  register: [LX, 515, "Register"],
  // Client.
  save: [LX, 620, "Save Creator"],
  book: [LX, 705, "Book Creator"],
  pay: [LX, 790, "Record Payment"],
  project: [LX, 875, "Create Project"],
  confirm: [LX, 960, "Confirm Delivery"],
  review: [LX, 1045, "Write Review"],
  // Admin.
  verify: [LX, 1150, "Verify Creators"],
  followers: [LX, 1235, "Check Follower Counts"],
  reports: [LX, 1320, "Handle Reports"],
  deactivate: [LX, 1405, "Deactivate Accounts"],
  // Registered User, with the two ways to log in.
  login: [790, 285, "Login"],
  chat: [1110, 285, "Chat"],
  loginEmail: [790, 385, "Login with Email"],
  loginGoogle: [1075, 385, "Login with Google"],
  // Middle: cases that others include or extend.
  verifyEmail: [MX, 515, "Verify Email"],
  avail: [MX, 702, "Check Availability"],
  quote: [MX, 790, "Create Quote / Invoice PDF"],
  team: [MX, 875, "Suggest Team"],
  link: [MX, 1165, "Link to Client Job"],
  // Creator.
  profile: [RX, 260, "Manage Profile & Portfolio"],
  packages: [RX, 345, "Manage Packages"],
  calendar: [RX, 430, "Manage Availability"],
  deliver: [RX, 515, "Deliver Work"],
  confirmPay: [RX, 600, "Confirm Payment"],
  respond: [RX, 700, "Respond to Booking"],
  crm: [RX, 790, "Manage Clients (CRM)"],
  insights: [RX, 875, "View Business Insights"],
  // Influencer.
  social: [RX, 975, "Add Social Links & Followers"],
  // Studio.
  members: [RX, 1080, "Manage Studio Team"],
  hire: [RX, 1165, "Hire Freelancer"],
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

/** Path through points; `cls` picks association, dashed relation or generalization. */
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
    `<rect x="${f(x - w / 2)}" y="${f(y - 9)}" width="${f(w)}" height="18" fill="#fff"/>`,
    `<text x="${f(x)}" y="${f(y)}" class="rel-label">${text}</text>`,
  );
}

/**
 * A stick-figure actor; (x, y) is the shoulder line.
 * @returns key points: hand (where association lines start), the other
 *   hand, head top and label bottom (where generalizations attach).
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
    x,
    y,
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
const user = actor(MX, 120, "Registered User", "left");
const visitor = actor(90, 390, "Visitor", "left");
const client = actor(90, 830, "Client", "left");
const admin = actor(90, 1275, "Admin", "left");
const creator = actor(1810, 620, "Creator", "right");
const influencer = actor(1810, 975, "Influencer", "right");
const studio = actor(1810, 1122, "Studio", "right");

fan(visitor, ["search", "compare", "profileView", "register"]);
fan(client, ["save", "book", "pay", "project", "confirm", "review"]);
fan(admin, ["verify", "followers", "reports", "deactivate"]);
fan(creator, ["profile", "packages", "calendar", "deliver", "confirmPay", "respond", "crm", "insights"]);
fan(influencer, ["social"]);
fan(studio, ["members", "hire"]);
// Registered User stands above the boundary, so its lines start below its label.
for (const id of ["login", "chat"]) path([user.labelBottom, edge(id, ...user.labelBottom)], "assoc");

// ------------------------------------------------------- generalizations
// The hollow triangle always points at the parent.

// Client, Admin and Creator are Registered Users: they log in and chat.
// Their lines join one branch above the boundary and share one triangle.
const spineTop = [SPINE_X, BUS_Y];
const top = [MX, BUS_Y];
path([admin.farHand, [SPINE_X, admin.y], [SPINE_X, client.y]], "line");
path([client.farHand, [SPINE_X, client.y], spineTop, top, user.headTop], "gen");
path([creator.headTop, [creator.x, BUS_Y], top], "line");
// A registered user can do everything a visitor can.
path([user.farHand, [visitor.x, user.y], visitor.headTop], "gen");
// An influencer is a creator who offers content creation (D-043).
path([influencer.headTop, creator.labelBottom], "gen");
// A studio is a creator with a team (D-025). Its line runs on the far
// right, outside Influencer, so it does not pass through it.
const outerX = W - 30;
path([studio.farHand, [outerX, studio.y], [outerX, creator.y], creator.farHand], "gen");

// Use case generalization: two ways to log in (D-013).
for (const id of ["loginEmail", "loginGoogle"]) {
  const [lx, ly] = CASES.login;
  const [cx, cy] = CASES[id];
  path([edge(id, lx, ly), edge("login", cx, cy)], "gen");
}

// ------------------------------------------------------ includes/extends
/** Dashed arrow from one use case to another, labelled at its midpoint. */
function relation(from, to, label) {
  const [fx, fy] = CASES[from];
  const [tx, ty] = CASES[to];
  const a = edge(from, tx, ty);
  const b = edge(to, fx, fy);
  path([a, b], "rel");
  relLabel((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, label);
}

// Sign-up sends a verification link (D-053).
relation("register", "verifyEmail", "includes");
// Booking checks the calendar, and so does the creator accepting
// (check_all_available in bookings/services.py, D-037).
relation("book", "avail", "includes");
relation("respond", "avail", "includes");
// Quotes and invoices are PDFs made from the CRM (D-079).
relation("crm", "quote", "includes");
// The project team matcher suggests people for each role (D-077).
relation("project", "team", "includes");
// A studio may tie a freelancer hire to one of its client jobs (D-025).
relation("link", "hire", "extends");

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
      if (cross(s, o)) { console.warn("line", JSON.stringify(s.map((q) => q.map(Math.round))), "crosses", JSON.stringify(segs[i + 1 + j].map((q) => q.map(Math.round)))); problems++; }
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
      .line { fill: none; stroke: #000; stroke-width: 1.2; }
    </style>
  </defs>
  <rect width="${W}" height="${H}" fill="#fff"/>
  <text x="${W / 2}" y="24" class="title">Use Case Diagram: PhotoSathi System</text>
  <rect x="${BOX.x}" y="${BOX.y}" width="${BOX.w}" height="${BOX.h}" fill="none" stroke="#000" stroke-width="1.3"/>
  ${lines.join("\n  ")}
  ${shapes.join("\n  ")}
</svg>
`;
writeFileSync(join(OUT, "10-use-case.svg"), svg);
console.log("wrote 10-use-case.svg");
