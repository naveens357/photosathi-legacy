/**
 * Builds PhotoSathi's black-and-white wireframes as SVG files for the
 * proposal's UI/UX appendix.
 *
 * Desktop screens follow the sketchy low-fidelity style the owner chose:
 * a browser window, crossed boxes where photos go, grey bars where text
 * goes, labelled buttons and a few dark callouts that name the key idea
 * of each screen. Phone screens use a cleaner grey-block style inside a
 * phone outline, with a tab bar at the bottom. Nothing here is a real
 * screen: the wireframes show layout and content only. Run:
 *
 *     node docs/diagrams/wireframes.mjs
 *
 * Outputs 20-wf-*.svg here; export-png.mjs turns them into PNGs.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** One drawing: collects SVG parts and writes them out. */
class Sheet {
  constructor(w, h) { this.w = w; this.h = h; this.p = []; }
  add(s) { this.p.push(s); return this; }
  /** Crossed box: where a photo or video goes. */
  xbox(x, y, w, h) {
    return this.add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" class="box"/><path d="M${x} ${y}L${x + w} ${y + h}M${x + w} ${y}L${x} ${y + h}" class="thin"/>`);
  }
  /** Grey bar: where a line of text goes. */
  bar(x, y, w, h = 9, dark = true) { return this.add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${dark ? "#7a7a7a" : "#bdbdbd"}"/>`); }
  text(x, y, s, cls = "t", anchor = "start") { return this.add(`<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}">${esc(s)}</text>`); }
  /** Labelled button with a small shadow. */
  btn(x, y, w, h, label, dark = false) {
    return this.add(`<rect x="${x + 2}" y="${y + 2}" width="${w}" height="${h}" rx="6" fill="#9a9a9a"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${dark ? "#222" : "#eee"}" class="line"/>`)
      .text(x + w / 2, y + h / 2 + 4.5, label, dark ? "tw" : "t", "middle");
  }
  /** Text field with placeholder text. */
  input(x, y, w, h, ph) {
    return this.add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#fff" class="line"/>`).text(x + 14, y + h / 2 + 4.5, ph, "ph");
  }
  /** Round photo with a cross (profile picture). */
  avatar(cx, cy, r) {
    const d = r * 0.7;
    return this.add(`<circle cx="${cx}" cy="${cy}" r="${r}" class="box"/><path d="M${cx - d} ${cy - d}L${cx + d} ${cy + d}M${cx + d} ${cy - d}L${cx - d} ${cy + d}" class="thin"/>`);
  }
  /** Checkbox, ticked or empty, with a label bar. */
  check(x, y, ticked, w = 80) {
    this.add(`<rect x="${x}" y="${y}" width="12" height="12" class="line" fill="#fff"/>`);
    if (ticked) this.add(`<path d="M${x + 2} ${y + 6}L${x + 5} ${y + 10}L${x + 11} ${y + 2}" class="line" fill="none"/>`);
    return this.bar(x + 20, y + 2, w);
  }
  /** Dark callout label with a curved arrow to (tx, ty). */
  note(x, y, label, tx, ty) {
    const w = label.length * 7 + 14;
    const sx = tx < x ? x : x + w;
    const mx = (sx + tx) / 2;
    return this.add(`<path d="M${sx} ${y + 10}Q${mx} ${y + 10 + (ty - y) * 0.15} ${tx} ${ty}" class="arrow"/><rect x="${x}" y="${y}" width="${w}" height="20" fill="#2b2b2b"/>`)
      .text(x + w / 2, y + 14, label, "tw", "middle");
  }
  /** Browser window frame with a title and an address bar. */
  browser(title, url) {
    const { w, h } = this;
    this.add(`<rect x="4" y="4" width="${w - 8}" height="${h - 8}" fill="#fff" class="frame"/><rect x="4" y="4" width="${w - 8}" height="22" fill="#e6e6e6" class="frame"/>`)
      .text(w / 2, 20, title, "tb", "middle")
      .add(`<path d="M${w - 26} 9L${w - 14} 21M${w - 14} 9L${w - 26} 21" class="line"/>`)
      .add(`<rect x="4" y="26" width="${w - 8}" height="30" fill="#f2f2f2" class="line"/>`)
      .btn(12, 31, 62, 20, "<  >").btn(80, 31, 24, 20, "C")
      .add(`<rect x="112" y="31" width="${w - 124}" height="20" rx="4" fill="#fff" class="line"/>`).text(120, 45, url, "t");
    return this;
  }
  /** Phone outline with a status bar and a bottom tab bar (active tab index). */
  phone(x, y, active) {
    const W = 220, H = 440;
    this.add(`<rect x="${x}" y="${y}" width="${W}" height="${H}" rx="26" fill="#fff" class="frame"/>`)
      .text(x + 24, y + 24, "9:41", "tb")
      .add(`<rect x="${x + 170}" y="${y + 15}" width="22" height="10" rx="2" class="line" fill="#222"/>`)
      .add(`<path d="M${x + 150} ${y + 25}V${y + 18}M${x + 156} ${y + 25}V${y + 15}M${x + 162} ${y + 25}V${y + 12}" class="line"/>`);
    const ty = y + H - 34;
    this.add(`<line x1="${x}" y1="${ty - 12}" x2="${x + W}" y2="${ty - 12}" stroke="#ddd"/>`);
    for (let i = 0; i < 4; i++) {
      const cx = x + 32 + i * 52;
      this.add(`<circle cx="${cx}" cy="${ty}" r="8" fill="${i === active ? "#222" : "#999"}"/>`);
      if (i === active) this.add(`<rect x="${cx - 10}" y="${ty + 14}" width="20" height="3" fill="#222"/>`);
    }
    return { x, y, W, H };
  }
  /** Grey block (phone style). */
  blk(x, y, w, h, r = 8, shade = "#dcdcdc") { return this.add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${shade}"/>`); }
  pill(x, y, w, h = 9) { return this.add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#555"/>`); }
  save(name) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.w} ${this.h}" width="${this.w}" height="${this.h}">
  <!-- PhotoSathi wireframe. Built by docs/diagrams/wireframes.mjs; edit that file, not this one. -->
  <style>
    text { font-family: "Comic Sans MS", "Segoe Print", "Chalkboard SE", cursive; fill: #222; }
    .t { font-size: 13px; } .tb { font-size: 14px; font-weight: 700; } .tw { font-size: 12px; fill: #fff; font-weight: 700; }
    .ph { font-size: 13px; fill: #888; } .h { font-size: 16px; } .s { font-size: 10.5px; }
    .frame { stroke: #222; stroke-width: 2.2; } .line { stroke: #222; stroke-width: 1.6; }
    .box { fill: #fff; stroke: #222; stroke-width: 1.8; } .thin { stroke: #222; stroke-width: 1.1; fill: none; }
    .arrow { fill: none; stroke: #222; stroke-width: 2; marker-end: url(#ah); }
  </style>
  <defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" fill="#222"/></marker></defs>
  <rect width="${this.w}" height="${this.h}" fill="#fff"/>
  ${this.p.join("\n  ")}
</svg>
`;
    writeFileSync(join(OUT, `${name}.svg`), svg);
    console.log("wrote", name);
  }
}

/** Shared desktop header: logo box, search, navigation buttons. */
function header(s) {
  s.xbox(24, 70, 90, 34);
  s.input(130, 72, 330, 30, "Search creators...");
  s.btn(560, 74, 110, 26, "Find creators").btn(680, 74, 84, 26, "Who's free").btn(774, 74, 54, 26, "Log in").btn(836, 74, 50, 26, "Join", true);
}

/** A creator card: photo, name and price bars, small button. */
function card(s, x, y, w, withCompare = false) {
  s.xbox(x, y, w, w * 0.72);
  const ty = y + w * 0.72 + 10;
  s.bar(x, ty, w * 0.75).bar(x, ty + 16, w * 0.45, 8, false).bar(x, ty + 30, w * 0.3, 8).bar(x + w * 0.55, ty + 30, w * 0.45, 8);
  if (withCompare) s.btn(x, ty + 46, 76, 20, "+ Compare");
}

// ------------------------------------------------------------ desktop: home
{
  const s = new Sheet(900, 530).browser("PhotoSathi", "https://www.photosathi.com/");
  header(s);
  s.xbox(24, 118, 852, 190);
  s.bar(60, 160, 340, 18).bar(60, 186, 260, 18).bar(60, 216, 300, 9, false);
  s.input(60, 240, 360, 32, "Wedding photographer in Pokhara...");
  s.btn(428, 243, 70, 26, "Search", true);
  ["Wedding", "Pasni", "Product", "Event", "Portrait"].forEach((l, i) => s.btn(60 + i * 86, 282, 78, 20, l));
  s.text(24, 336, "Featured creators", "h");
  for (let i = 0; i < 5; i++) card(s, 24 + i * 172, 348, 156);
  s.note(640, 160, "Plain-language search", 422, 256);
  s.save("20-wf-home");
}

// ---------------------------------------------------------- desktop: search
{
  const s = new Sheet(900, 600).browser("PhotoSathi: Find creators", "https://www.photosathi.com/creators");
  header(s);
  s.add(`<rect x="24" y="118" width="190" height="460" fill="#f4f4f4" class="line"/>`);
  const filters = ["Free on (date)", "Shoot type", "District", "Budget (NPR)", "Service", "Rating"];
  filters.forEach((f, i) => {
    const y = 134 + i * 62;
    s.text(36, y + 10, f, "t").add(`<rect x="36" y="${y + 18}" width="164" height="26" rx="5" fill="#fff" class="line"/>`).text(186, y + 36, "v", "t", "middle");
  });
  s.btn(36, 512, 164, 26, "Apply filters", true);
  s.text(232, 136, "24 creators free on 12 Mangsir (only free creators shown)", "h");
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) card(s, 232 + c * 164, 152 + r * 210, 148, true);
  s.save("21-wf-search");
}

// --------------------------------------------------------- desktop: profile
{
  const s = new Sheet(900, 640).browser("PhotoSathi: Creator profile", "https://www.photosathi.com/creators/24");
  header(s);
  s.avatar(70, 160, 40);
  s.bar(126, 132, 220, 18).bar(126, 160, 150, 9, false).bar(126, 178, 190, 9, false);
  s.btn(126, 196, 96, 22, "Verified").btn(230, 196, 120, 22, "4.8 (32 reviews)");
  s.text(24, 252, "Portfolio", "h");
  for (let i = 0; i < 6; i++) s.xbox(24 + (i % 3) * 172, 264 + Math.floor(i / 3) * 122, 160, 110);
  s.text(24, 528, "Reviews (only from completed bookings)", "h");
  for (let i = 0; i < 2; i++) { s.avatar(42, 556 + i * 40, 12); s.bar(64, 548 + i * 40, 260).bar(64, 564 + i * 40, 380, 8, false); }
  // Booking panel.
  s.add(`<rect x="560" y="118" width="316" height="500" rx="8" fill="#fafafa" class="line"/>`);
  s.text(578, 146, "Packages", "h");
  for (let i = 0; i < 3; i++) {
    const y = 158 + i * 46;
    s.add(`<rect x="578" y="${y}" width="280" height="38" rx="5" fill="#fff" class="line"/>`).bar(590, y + 9, 130).bar(590, y + 24, 90, 7, false).text(846, y + 24, "NPR 45,000", "t", "end");
  }
  s.text(578, 318, "Availability", "h").text(858, 318, "dark = busy, cannot be booked", "s", "end");
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
    const busy = (r * 7 + c) % 9 === 3;
    s.add(`<rect x="${578 + c * 40}" y="${330 + r * 32}" width="34" height="26" fill="${busy ? "#7a7a7a" : "#fff"}" class="line"/>`);
  }
  s.btn(578, 466, 280, 34, "Request booking", true).btn(578, 510, 136, 28, "Message").btn(722, 510, 136, 28, "+ Compare");
  s.save("22-wf-profile");
}

// --------------------------------------------------------- desktop: booking
{
  const s = new Sheet(900, 600).browser("PhotoSathi: Booking", "https://www.photosathi.com/bookings/118");
  header(s);
  const steps = ["Requested", "Accepted", "Confirmed", "Delivered", "Completed"];
  steps.forEach((st, i) => {
    const x = 60 + i * 150;
    s.add(`<circle cx="${x}" cy="140" r="12" fill="${i < 3 ? "#222" : "#fff"}" class="line"/>`).text(x, 170, st, "s", "middle");
    if (i) s.add(`<line x1="${x - 138}" y1="140" x2="${x - 12}" y2="140" class="line"/>`);
  });
  s.text(24, 210, "One record: agreed price, dates and package", "h");
  s.bar(24, 222, 300).bar(24, 240, 220, 8, false).bar(24, 256, 260, 8, false);
  s.text(24, 296, "Payments", "h");
  for (let i = 0; i < 3; i++) {
    const y = 308 + i * 30;
    s.add(`<rect x="24" y="${y}" width="480" height="26" fill="#fff" class="line"/>`).bar(34, y + 9, 90).bar(150, y + 9, 80, 8, false).text(490, y + 18, i < 2 ? "Confirmed" : "Awaiting", "s", "end");
  }
  s.btn(24, 404, 140, 24, "+ Record payment");
  s.text(24, 456, "Deliverables", "h");
  [true, true, false, false].forEach((t, i) => s.check(24, 470 + i * 24, t, 200));
  // Chat panel.
  s.add(`<rect x="560" y="196" width="316" height="380" rx="8" fill="#fafafa" class="line"/>`).text(578, 222, "Chat with the creator", "h");
  for (let i = 0; i < 4; i++) {
    const mine = i % 2 === 1;
    s.add(`<rect x="${mine ? 690 : 578}" y="${240 + i * 60}" width="170" height="44" rx="10" fill="${mine ? "#d0d0d0" : "#fff"}" class="line"/>`).bar(mine ? 702 : 590, 254 + i * 60, 120, 7).bar(mine ? 702 : 590, 268 + i * 60, 80, 7, false);
  }
  s.input(578, 530, 210, 30, "Write a message...").btn(796, 532, 64, 26, "Send", true);
  s.save("23-wf-booking");
}

// ------------------------------------------------------------ phone screens
{
  const s = new Sheet(760, 480);
  // Home and search.
  let p = s.phone(20, 20, 0);
  s.pill(p.x + 22, p.y + 50, 90, 10);
  s.add(`<rect x="${p.x + 20}" y="${p.y + 72}" width="180" height="30" rx="8" fill="#fff" stroke="#999" stroke-width="2"/><circle cx="${p.x + 38}" cy="${p.y + 86}" r="6" fill="none" stroke="#555" stroke-width="2"/><path d="M${p.x + 42} ${p.y + 91}l6 6" stroke="#555" stroke-width="2"/>`);
  s.pill(p.x + 22, p.y + 124, 64, 9);
  [[22, 78], [108, 64], [180, 24]].forEach(([dx, w]) => s.blk(p.x + dx, p.y + 142, w, 20, 6));
  [[22, 46], [76, 70], [154, 46]].forEach(([dx, w]) => s.blk(p.x + dx, p.y + 168, w, 20, 6));
  s.pill(p.x + 22, p.y + 214, 92, 9);
  for (let i = 0; i < 3; i++) { s.blk(p.x + 20, p.y + 232 + i * 50, 180, 40, 6); s.pill(p.x + 30, p.y + 242 + i * 50, 80, 6); }
  // Creator profile.
  p = s.phone(270, 20, 1);
  s.pill(p.x + 22, p.y + 48, 100, 10).pill(p.x + 22, p.y + 64, 46, 9);
  s.blk(p.x + 16, p.y + 86, 188, 100, 8);
  s.add(`<rect x="${p.x + 96}" y="${p.y + 194}" width="28" height="3" fill="#ccc"/>`);
  for (let i = 0; i < 4; i++) {
    s.add(`<circle cx="${p.x + 38}" cy="${p.y + 226 + i * 46}" r="14" fill="#dcdcdc"/>`);
    s.pill(p.x + 62, p.y + 218 + i * 46, 120, 6).pill(p.x + 62, p.y + 230 + i * 46, 70, 6);
  }
  // Portfolio grid.
  p = s.phone(520, 20, 2);
  s.pill(p.x + 22, p.y + 48, 100, 10).pill(p.x + 22, p.y + 64, 46, 9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
    const x = p.x + 16 + c * 98, y = p.y + 86 + r * 98;
    s.blk(x, y, 88, 68, 6).pill(x, y + 74, 84, 4).pill(x, y + 82, 40, 4);
  }
  s.save("24-wf-phone-browse");
}
{
  const s = new Sheet(760, 480);
  // Booking request with a calendar.
  let p = s.phone(20, 20, 1);
  s.pill(p.x + 22, p.y + 48, 110, 10).pill(p.x + 22, p.y + 64, 60, 9);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) {
    const pick = r === 2 && (c === 3 || c === 4), busy = (r * 7 + c) % 11 === 5;
    s.blk(p.x + 18 + c * 26, p.y + 90 + r * 26, 22, 22, 4, pick ? "#333" : busy ? "#9a9a9a" : "#e6e6e6");
  }
  s.blk(p.x + 18, p.y + 228, 184, 30, 6).blk(p.x + 18, p.y + 266, 184, 30, 6);
  s.blk(p.x + 18, p.y + 330, 184, 34, 17, "#333");
  // Chat.
  p = s.phone(270, 20, 2);
  s.pill(p.x + 22, p.y + 48, 100, 10);
  for (let i = 0; i < 5; i++) {
    const mine = i % 2 === 1;
    s.blk(mine ? p.x + 84 : p.x + 18, p.y + 76 + i * 54, 118, 40, 12, mine ? "#c8c8c8" : "#e6e6e6");
  }
  s.blk(p.x + 18, p.y + 352, 150, 28, 14).add(`<circle cx="${p.x + 188}" cy="${p.y + 366}" r="14" fill="#333"/>`);
  // Bookings list with status.
  p = s.phone(520, 20, 3);
  s.pill(p.x + 22, p.y + 48, 100, 10);
  [60, 40, 52, 36].forEach((w, i) => s.blk(p.x + 18 + i * 46, p.y + 70, 40, 18, 9, i === 0 ? "#333" : "#e6e6e6"));
  for (let i = 0; i < 5; i++) {
    s.blk(p.x + 16, p.y + 102 + i * 56, 188, 48, 8);
    s.add(`<circle cx="${p.x + 38}" cy="${p.y + 126 + i * 56}" r="12" fill="#bdbdbd"/>`).pill(p.x + 58, p.y + 116 + i * 56, 90, 6).pill(p.x + 58, p.y + 128 + i * 56, 56, 6);
    s.blk(p.x + 152, p.y + 118 + i * 56, 42, 14, 7, "#9a9a9a");
  }
  s.save("25-wf-phone-book");
}
