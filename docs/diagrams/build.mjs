/**
 * Builds PhotoSathi's UML activity diagrams as SVG files.
 *
 * Every diagram uses the same style as the module's library-system example:
 * rounded cyan action boxes, salmon boxes for a failed path, an orange final
 * action, white decision diamonds, a black start dot, ringed end dots and a
 * grid background. Drawing them from one script keeps the style identical
 * and lets a diagram be changed by editing a few lines and re-running:
 *
 *     node docs/diagrams/build.mjs
 *
 * Each diagram follows the real rules in the Django API (Guardrail 3: the
 * rules live only in the backend). The file and decision ID behind every
 * check is noted next to the step that draws it.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const WIDTH = 660;
/** x of the main column, the right-hand column and the left-hand column. */
const M = 330;
const R = 565;
const L = 100;
/**
 * Half-width and half-height of a decision diamond that holds a question.
 * UML puts the question inside the diamond ("Email verified?") and the
 * answers ("Yes" / "No") on the arrows that leave it, so the diamond must be
 * big enough for two short lines. An empty diamond keeps the small size.
 */
const DW = 88;
const DH = 38;

/** Escape text for SVG. */
const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * One diagram being drawn.
 *
 * Steps on the main column are placed with a cursor (`cur`), so the
 * vertical spacing stays even; side branches are placed by hand with the
 * coordinates the step and decision helpers return.
 */
class Diagram {
  /** @param {string} title shown in a comment at the top of the file. */
  constructor(title) {
    this.title = title;
    this.parts = [];
    this.cur = { x: M, y: 26 };
    this.maxY = 0;
    this.parts.push(`<circle cx="${M}" cy="14" r="12" fill="#000"/>`);
  }

  /** Keep track of the lowest point so the canvas can be sized to fit. */
  grow(y) {
    this.maxY = Math.max(this.maxY, y);
  }

  /**
   * Draw an arrow through the given points.
   * @param {number[][]} pts [[x, y], ...]
   */
  flow(pts) {
    const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
    this.parts.push(`<path class="flow" d="${d}"/>`);
    pts.forEach(([, y]) => this.grow(y));
  }

  /**
   * A label for a flow. With `bg` it sits on the line on a white patch,
   * like the example's "Not available"; without, it floats above a line.
   */
  label(x, y, text, bg = true, cls = "") {
    const lines = text.split("\n");
    if (bg) {
      const w = Math.max(...lines.map((l) => l.length)) * 5.8 + 8;
      const h = lines.length * 15 + 2;
      this.parts.push(
        `<rect class="lbl" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}"/>`,
      );
    }
    lines.forEach((l, i) => {
      const ty = y + (i - (lines.length - 1) / 2) * 15;
      const c = cls ? ` class="${cls}"` : "";
      this.parts.push(`<text${c} x="${x}" y="${ty}">${esc(l)}</text>`);
    });
  }

  /**
   * An action box centred on x with its top at y.
   * @param {"act"|"fail"|"done"} kind colour of the box.
   * @returns the box's edges and centre, for drawing flows to it.
   */
  box(x, y, text, kind = "act", w) {
    const lines = text.split("\n");
    const h = lines.length > 1 ? 40 : 38;
    w = w ?? Math.max(110, Math.max(...lines.map((l) => l.length)) * 6.6 + 34);
    this.parts.push(
      `<rect class="${kind}" x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/>`,
    );
    this.label(x, y + h / 2, text, false);
    this.grow(y + h);
    return {
      x,
      y,
      w,
      h,
      top: [x, y],
      bottom: [x, y + h],
      left: [x - w / 2, y + h / 2],
      right: [x + w / 2, y + h / 2],
      cy: y + h / 2,
    };
  }

  /**
   * A decision diamond centred on (x, y).
   * @param {string} [text] the question, e.g. "Email\nverified?". Without
   *   one the diamond is drawn small and empty (the journeys use this).
   */
  diamond(x, y, text) {
    const hw = text ? DW : 14;
    const hh = text ? DH : 14;
    this.parts.push(
      `<path class="dec" d="M${x} ${y - hh}L${x + hw} ${y}L${x} ${y + hh}L${x - hw} ${y}z"/>`,
    );
    if (text) this.label(x, y, text, false, "q");
    this.grow(y + hh);
    return {
      x,
      y,
      hw,
      hh,
      top: [x, y - hh],
      bottom: [x, y + hh],
      left: [x - hw, y],
      right: [x + hw, y],
    };
  }

  /** An end node (ringed black dot) centred on (x, y). */
  end(x, y) {
    this.parts.push(
      `<circle cx="${x}" cy="${y}" r="13" fill="#b3e8ee" stroke="#333" stroke-width="1.2"/>`,
      `<circle cx="${x}" cy="${y}" r="8" fill="#000"/>`,
    );
    this.grow(y + 13);
    return { top: [x, y - 13] };
  }

  /**
   * A box beside decision `d`, joined to it by a labelled arrow.
   * @param {"left"|"right"} dir which column the box goes in.
   */
  side(d, dir, flowLabel, text, kind = "fail", w = 124) {
    const right = dir === "right";
    const x = right ? R : L;
    const edge = right ? x - w / 2 : x + w / 2;
    this.flow([right ? d.right : d.left, [edge, d.y]]);
    this.label((d.x + (right ? d.hw : -d.hw) + edge) / 2, d.y, flowLabel);
    return this.box(x, d.y - 20, text, kind, w);
  }

  /**
   * Next action on the main column, joined to the one above.
   * @param {string} [label] text on the incoming arrow (e.g. "Valid").
   */
  step(text, { kind = "act", gap = 62, label, w } = {}) {
    const b = this.box(M, this.cur.y + gap, text, kind, w);
    this.flow([[M, this.cur.y], b.top]);
    if (label) this.label(M, this.cur.y + gap / 2, label);
    this.cur = { x: M, y: b.y + b.h };
    return b;
  }

  /**
   * Next decision on the main column, joined to the action above.
   * @param {string} [text] the question written inside the diamond; leave
   *   it out for the small empty diamond the journeys use.
   * @param {number} [gap] space from the node above to the diamond's top.
   * @param {string} [label] answer on the incoming arrow, when the node
   *   above is another decision (e.g. "Yes").
   */
  decide(text, { gap = 58, label } = {}) {
    const hh = text ? DH : 14;
    const d = this.diamond(M, this.cur.y + gap + hh, text);
    this.flow([[M, this.cur.y], d.top]);
    if (label) this.label(M, this.cur.y + gap / 2, label);
    this.cur = { x: M, y: d.bottom[1] };
    return d;
  }

  /** An end node under side box `b`, for a branch that stops there. */
  endBelow(b) {
    const e = this.end(b.x, b.y + b.h + 50);
    this.flow([b.bottom, e.top]);
  }

  /** End node on the main column. */
  finish() {
    const e = this.end(M, this.cur.y + 48);
    this.flow([[M, this.cur.y], e.top]);
  }

  /** The whole SVG document. */
  render() {
    const h = this.maxY + 24;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${h}" width="${WIDTH}" height="${h}" font-family="Calibri, Carlito, 'Segoe UI', Arial, sans-serif" font-size="13" fill="#333">
  <!-- PhotoSathi activity diagram: ${esc(this.title)}. Built by docs/diagrams/build.mjs; edit that file, not this one. -->
  <title>${esc(this.title)}</title>
  <defs>
    <pattern id="minor" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#eeeeee"/></pattern>
    <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><rect width="50" height="50" fill="url(#minor)"/><path d="M50 0H0V50" fill="none" stroke="#dddddd"/></pattern>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" fill="#333"/></marker>
    <style>
      .flow { fill: none; stroke: #333; stroke-width: 1.6; marker-end: url(#arrow); }
      .act  { fill: #b3e8ee; stroke: #333; stroke-width: 1.2; }
      .fail { fill: #f8c7b3; stroke: #333; stroke-width: 1.2; }
      .done { fill: #ffb000; stroke: #333; stroke-width: 1.2; }
      .dec  { fill: #fff; stroke: #333; stroke-width: 1.2; }
      .lbl  { fill: #fff; }
      .q    { font-size: 12px; }
      text  { text-anchor: middle; dominant-baseline: middle; }
    </style>
  </defs>
  <rect width="${WIDTH}" height="${h}" fill="#fff"/>
  <rect width="${WIDTH}" height="${h}" fill="url(#grid)"/>
  ${this.parts.join("\n  ")}
</svg>
`;
  }
}

/** Every diagram, keyed by output file name. */
const DIAGRAMS = {
  // Activity diagrams. Each check is a decision diamond with its question
  // written inside, and the answers ("Yes" / "No", or the named choices)
  // on the arrows that leave it, as UML activity diagrams require.

  /** Sign-up, email check and the required profile (D-013, D-045, D-053, D-071). */
  "01-sign-up.svg"() {
    const g = new Diagram("Sign-up and account set-up");
    g.step("Choose role and enter name, email, password");
    const d1 = g.decide("Email already\nregistered?");
    g.endBelow(g.side(d1, "right", "Yes", "Account not\ncreated"));
    g.step("Create account, hash password (Argon2id)", { label: "No", gap: 70 });
    const send = g.step("Send verification email");
    const d2 = g.decide("Email\nverified?");
    const resend = g.side(d2, "right", "No", "Resend\nverification link", "act");
    g.flow([resend.top, [R, send.cy], send.right]);
    const d3 = g.decide("Is the user\na client?", { gap: 70, label: "Yes" });
    // Clients skip the profile checklist (D-045 applies to professionals);
    // their branch is drawn once the final box's position is known.
    const fill = g.step("Fill required profile checklist", {
      label: "No",
      gap: 70,
      w: 230,
    });
    const d4 = g.decide("Profile\ncomplete?");
    const hidden = g.side(d4, "right", "No", "Hidden from\nsearch");
    g.flow([hidden.top, [R, fill.cy], fill.right]);
    g.step("Listed in search", { label: "Yes", gap: 70 });
    const done = g.step("Open dashboard", { kind: "done" });
    g.flow([d3.left, [L, d3.y], [L, done.cy], done.left]);
    g.label((d3.left[0] + L) / 2, d3.y, "Yes");
    g.finish();
    return g;
  },

  /** A client sends a booking request (D-037, D-050, D-053, D-068). */
  "02-booking-request.svg"() {
    const g = new Diagram("Booking request");
    g.step("Search creators by shoot type, place, budget");
    g.step("Choose a creator and shoot dates");
    const d1 = g.decide("Creator free on\nshoot dates?");
    g.endBelow(g.side(d1, "right", "No", "Creator not\navailable"));
    const click = g.step("Click Request booking", { label: "Yes", gap: 70 });
    const d2 = g.decide("Signed in with\nverified email?");
    const reg = g.side(d2, "right", "No", "Sign in, or sign\nup and verify", "act", 130);
    g.flow([reg.top, [R, click.cy], click.right]);
    const d3 = g.decide("Request already\npending?", { gap: 70, label: "Yes" });
    g.endBelow(g.side(d3, "left", "Yes", "Request not\nsent"));
    g.step("Send booking request", { label: "No", gap: 70 });
    g.step("Save client, creator, dates and price");
    g.step("Booking status: Requested", { kind: "done" });
    g.finish();
    return g;
  },

  /** The creator answers a request; bookings/services.py (D-018, D-037). */
  "03-creator-response.svg"() {
    const g = new Diagram("Creator answers a booking request");
    g.step("Creator receives booking request");
    g.step("Creator reviews dates, brief and price");
    const d1 = g.decide("Creator's\nanswer?");
    g.endBelow(g.side(d1, "left", "Decline", "Booking\ndeclined"));
    const ctr = g.side(d1, "right", "Counter", "Send counter\nprice and note", "act", 120);
    const d2 = g.diamond(R, ctr.y + ctr.h + 40 + DH, "Client accepts\nnew price?");
    g.flow([ctr.bottom, d2.top]);
    const cdec = g.box(R, d2.bottom[1] + 50, "Client declines\noffer", "fail", 120);
    g.flow([d2.bottom, cdec.top]);
    g.label(R, d2.bottom[1] + 25, "No");
    g.endBelow(cdec);
    // An accepted counter-offer joins the main path at the same check
    // (accept_counter also calls check_all_available).
    const d3 = g.decide("Creator free on\nall dates?", { gap: 100, label: "Accept" });
    const jx = d2.left[0] - 30;
    g.flow([d2.left, [jx, d2.y], [jx, d3.y], d3.right]);
    g.label(jx, (d2.y + d3.y) / 2, "Yes");
    g.endBelow(g.side(d3, "left", "No", "Cannot\nconfirm"));
    g.step("Set agreed price", { label: "Yes", gap: 70 });
    g.step("Notify client");
    g.step("Booking status: Confirmed", { kind: "done" });
    g.finish();
    return g;
  },

  /** Delivery, completion and review (D-007, D-009, D-018, D-062). */
  "04-delivery-review.svg"() {
    const g = new Diagram("Delivery, completion and review");
    g.step("Shoot takes place on the booked days");
    const d1 = g.decide("Last shoot day\npassed?");
    g.endBelow(g.side(d1, "right", "No", "Cannot deliver\nyet"));
    const link = g.step("Creator adds Drive / Dropbox / OneDrive link", {
      label: "Yes",
      gap: 70,
    });
    const d2 = g.decide("Link valid?");
    const f2 = g.side(d2, "left", "No", "Link\nrefused");
    g.flow([f2.top, [L, link.cy], link.left]);
    g.step("Status: Delivered, client notified", { label: "Yes", gap: 70 });
    g.step("Client confirms work received");
    g.step("Status: Completed, review unlocked");
    const write = g.step("Client writes review: 1-5 stars and reason");
    const d3 = g.decide("Reason 30+\ncharacters?");
    const f3 = g.side(d3, "left", "No", "Review\nrefused");
    g.flow([f3.top, [L, write.cy], write.left]);
    g.step("Save review with the booking", { label: "Yes", gap: 70 });
    g.step("Update creator rating", { kind: "done" });
    g.finish();
    return g;
  },

  /** Payment records confirmed by the other side; bookings/progress.py (D-026). */
  "05-payment-record.svg"() {
    const g = new Diagram("Payment record");
    g.step("Client or creator opens the booking");
    const d1 = g.decide("Booking\nconfirmed?");
    g.endBelow(g.side(d1, "right", "No", "Payments not\nallowed yet"));
    const enter = g.step("Enter amount, method, date and note", {
      label: "Yes",
      gap: 70,
    });
    const d2 = g.decide("Past date and\nwithin balance?");
    const f2 = g.side(d2, "left", "No", "Payment\nrefused");
    g.flow([f2.top, [L, enter.cy], enter.left]);
    g.step("Save payment record (unconfirmed)", { label: "Yes", gap: 70 });
    g.step("Other side checks the payment");
    const d3 = g.decide("Payment\ncorrect?");
    // A wrong record is removed; it never counted towards the paid total.
    g.endBelow(g.side(d3, "right", "No", "Recorder removes\nthe record", "fail", 130));
    g.step("Other side confirms payment", { label: "Yes", gap: 70 });
    g.step("Update paid total and balance", { kind: "done" });
    g.finish();
    return g;
  },

  /** Deliverables checklist; DELIVERABLE_MOVES in bookings/progress.py (D-026). */
  "06-deliverables.svg"() {
    const g = new Diagram("Deliverables checklist");
    g.step("Creator adds item to checklist (To do)");
    const work = g.step("Creator works on item (In progress)");
    g.step("Creator marks item Ready for review");
    g.step("Client reviews the item");
    const d1 = g.decide("Item\napproved?");
    const ch = g.side(d1, "right", "No", "Client says what\nmust change", "act");
    g.flow([ch.top, [R, work.cy], work.right]);
    g.step("Item marked Approved", { label: "Yes", gap: 70 });
    const d2 = g.decide("More items\nleft?");
    g.flow([d2.left, [L, d2.y], [L, work.cy], work.left]);
    g.label((d2.left[0] + L) / 2, d2.y, "Yes");
    g.step("Update checklist progress", { kind: "done", label: "No", gap: 70 });
    g.finish();
    return g;
  },

  /** A studio hires a freelancer for a client job (D-025). */
  "07-studio-hire.svg"() {
    const g = new Diagram("Studio hires a freelancer");
    g.step("Studio has a confirmed client booking");
    const search = g.step("Search freelancers for the job");
    const d1 = g.decide("Freelancer free\non job dates?");
    const f1 = g.side(d1, "right", "No", "Pick another\nfreelancer", "act");
    g.flow([f1.top, [R, search.cy], search.right]);
    g.step("Send hire request linked to the client job", { label: "Yes", gap: 70 });
    const d2 = g.decide("Job belongs to\nthis studio?");
    g.endBelow(g.side(d2, "right", "No", "Request\nrefused"));
    g.step("Freelancer reviews the request", { label: "Yes", gap: 70 });
    const d3 = g.decide("Freelancer's\nanswer?");
    g.endBelow(g.side(d3, "left", "Decline", "Freelancer\nnot hired"));
    const ctr = g.side(d3, "right", "Counter", "Studio accepts\nnew price", "act");
    const crew = g.step("Freelancer added to the job's crew", { label: "Accept", gap: 70 });
    g.flow([ctr.bottom, [R, crew.cy], crew.right]);
    g.step("Hide client from freelancer, crew cost from client", { w: 330 });
    g.step("Update job margin after crew", { kind: "done" });
    g.finish();
    return g;
  },

  /** Projects: hire a team into one brief with a group chat (D-044, D-077). */
  "08-project-team.svg"() {
    const g = new Diagram("Project team and group chat");
    g.step("Open a new project");
    const d1 = g.decide("User is a client\nor studio?");
    g.endBelow(g.side(d1, "right", "No", "Project not\nallowed"));
    g.step("Write brief, date and roles needed", { label: "Yes", gap: 70 });
    g.step("Assistant suggests creators for each role");
    const send = g.step("Send hire request for each role");
    const d2 = g.decide("Creator\naccepts?");
    const other = g.side(d2, "right", "No", "Hire someone\nelse", "act");
    g.flow([other.top, [R, send.cy], send.right]);
    g.step("Add member to the project team", { label: "Yes", gap: 70 });
    g.step("Open live group chat for confirmed members");
    g.step("Update project team", { kind: "done" });
    g.finish();
    return g;
  },

  /** One-to-one chat; chat/views.py and chat/consumers.py (D-019, D-029, D-059). */
  "09-chat.svg"() {
    const g = new Diagram("One-to-one chat");
    g.step("Open a creator's profile");
    g.step("Click Message");
    const d1 = g.decide("User is a client\nor studio?");
    g.endBelow(g.side(d1, "right", "No", "Cannot start\nchat"));
    const d2 = g.decide("Either person\nblocked?", { gap: 70, label: "Yes" });
    g.endBelow(g.side(d2, "left", "Yes", "Cannot\nmessage"));
    g.step("Open or reuse the conversation", { label: "No", gap: 70 });
    g.step("Connect WebSocket with sign-in token");
    const d3 = g.decide("WebSocket\nconnected?");
    const rest = g.side(d3, "right", "No", "Send and load\nover REST", "act");
    g.step("Send message live", { label: "Yes", gap: 70 });
    const done = g.step("Save message, notify other person", { kind: "done" });
    g.flow([rest.bottom, [R, done.cy], done.right]);
    g.finish();
    return g;
  },

  // ----------------------------------------------------------------------
  // Journeys: the same system seen by one kind of user from start to end.

  /** A potential client finds, hires and reviews a creator (D-035, D-063). */
  "12-client-journey.svg"() {
    const g = new Diagram("Potential client journey");
    const search = g.step("Visit PhotoSathi and search creators");
    const cmp = g.step("Compare profiles, packages and reviews");
    const d1 = g.decide();
    const ask = g.side(d1, "right", "None suitable", "Request prices\nfrom 2-3 creators", "act", 130);
    g.flow([ask.top, [R, cmp.cy], cmp.right]);
    g.step("Sign in, or sign up and verify email", { label: "Found one", gap: 80 });
    g.step("Chat with the creator about the shoot");
    g.step("Send booking request with dates and budget");
    const d2 = g.decide();
    const other = g.side(d2, "left", "Declined", "Choose another\ncreator");
    g.flow([other.top, [L, search.cy], search.left]);
    const ctr = g.side(d2, "right", "Counter-offer", "Accept the\nnew price", "act");
    const conf = g.step("Booking confirmed", { label: "Accepted", gap: 80 });
    g.flow([ctr.bottom, [R, conf.cy], conf.right]);
    g.step("Record payments to the creator");
    const check = g.step("Receive delivery link and check work");
    const d3 = g.decide();
    const fix = g.side(d3, "right", "Not right", "Ask for changes\nin chat", "act");
    g.flow([fix.top, [R, check.cy], check.right]);
    g.step("Confirm work received", { label: "All good", gap: 80 });
    g.step("Write a review with stars and a reason");
    g.step("Booking completed", { kind: "done", gap: 70 });
    g.finish();
    return g;
  },

  /** A studio runs a client job with its team and hired crew (D-025, D-078). */
  "13-studio-journey.svg"() {
    const g = new Diagram("Studio journey");
    g.step("Sign up as a studio with a business name");
    g.step("Complete profile, portfolio and packages");
    g.step("Invite team members");
    const d1 = g.decide();
    const named = g.side(d1, "right", "Not on PhotoSathi", "List by name\nwith a link", "act");
    const shown = g.step("Team shown on studio profile", { label: "Accepted", gap: 80 });
    g.flow([named.bottom, [R, shown.cy], shown.right]);
    g.step("Receive a client booking request");
    const d2 = g.decide();
    const dec = g.side(d2, "left", "Decline", "Booking\ndeclined");
    const e2 = g.end(L, dec.y + dec.h + 64);
    g.flow([dec.bottom, e2.top]);
    g.step("Plan the job: tasks, roles and crew", { label: "Accept", gap: 80 });
    const d3 = g.decide();
    const hire = g.side(d3, "right", "Need extra crew", "Hire freelancer\nfor this job", "act");
    const track = g.step("Shoot and track deliverables", { label: "Team is enough", gap: 80 });
    g.flow([hire.bottom, [R, track.cy], track.right]);
    g.step("Deliver work by Drive / Dropbox link");
    g.step("Record client payments and crew pay");
    g.step("Review job margin and insights", { kind: "done", gap: 70 });
    g.finish();
    return g;
  },

  /** A freelance photographer or videographer gets and delivers work (D-045, D-018). */
  "14-freelancer-journey.svg"() {
    const g = new Diagram("Freelancer journey");
    g.step("Sign up as a photographer or videographer");
    const fill = g.step("Fill required profile checklist");
    const d1 = g.decide();
    const hidden = g.side(d1, "right", "Incomplete", "Hidden from\nsearch");
    g.flow([hidden.top, [R, fill.cy], fill.right]);
    g.step("Set packages, NPR rates and busy days", { label: "Complete", gap: 80 });
    g.step("Receive client booking or studio hire");
    const d2 = g.decide();
    const dec = g.side(d2, "left", "Decline", "Request\ndeclined");
    const e2 = g.end(L, dec.y + dec.h + 64);
    g.flow([dec.bottom, e2.top]);
    const ctr = g.side(d2, "right", "Counter-offer", "Send counter\nprice", "act");
    const conf = g.step("Booking confirmed, day blocked", { label: "Accept", gap: 80 });
    g.flow([ctr.bottom, [R, conf.cy], conf.right]);
    g.label(R + 38, (ctr.y + ctr.h + conf.cy) / 2, "Price\naccepted", false);
    g.step("Shoot and update deliverables checklist");
    g.step("Deliver work by Drive / Dropbox link");
    g.step("Confirm payments received");
    g.step("Get a review and reply to it", { kind: "done", gap: 70 });
    g.finish();
    return g;
  },

  /** An influencer / content creator is listed and hired (D-043, D-070, D-073). */
  "15-content-creator-journey.svg"() {
    const g = new Diagram("Content creator and influencer journey");
    g.step("Sign up as an influencer");
    const add = g.step("Add niches, social links, followers, reels");
    const d1 = g.decide();
    const hidden = g.side(d1, "right", "Rule not met", "Not listed\nin search");
    g.flow([hidden.top, [R, add.cy], add.right]);
    g.step("Listed on the Influencers page", { label: "Public, 5,000+", gap: 80 });
    const d2 = g.decide();
    const mark = g.side(d2, "right", "Admin checked", "Shown as checked\nby PhotoSathi", "act", 130);
    const req = g.step("Receive request from a business", { label: "Self-reported", gap: 80 });
    g.flow([mark.bottom, [R, req.cy], req.right]);
    const d3 = g.decide();
    const team = g.side(d3, "right", "With a team", "Join project and\ngroup chat", "act", 130);
    g.step("Accept booking and create content", { label: "Own phone", gap: 80 });
    const deliver = g.step("Deliver post links, record payment");
    g.flow([team.bottom, [R, deliver.cy], deliver.right]);
    g.step("Get a review from the business", { kind: "done", gap: 70 });
    g.finish();
    return g;
  },
};

for (const [name, draw] of Object.entries(DIAGRAMS)) {
  writeFileSync(join(OUT, name), draw().render());
  console.log("wrote", name);
}
