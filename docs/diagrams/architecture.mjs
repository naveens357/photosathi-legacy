/**
 * Builds PhotoSathi's system architecture diagram as an SVG file.
 *
 * Four layers, top to bottom: the clients (website in a browser, mobile
 * app on Android and iOS), the edge (Nginx with HTTPS), the application
 * (Next.js server for web pages, Django API under Uvicorn for REST and
 * WebSocket chat) and the data stores (PostgreSQL, Redis, media volume).
 * External services sit on the right and the build pipeline on the left.
 * One API holds every business rule, so the website and the app are thin
 * clients of it (D-001, D-014, D-031, D-052). Run:
 *
 *     node docs/diagrams/architecture.mjs
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const W = 1240;
const H = 900;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const parts = [];

/** A box with a bold title and smaller detail lines. @returns its edges. */
function box(x, y, w, h, title, lines, fill, stroke) {
  parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`);
  const total = 18 + lines.length * 16;
  let ty = y + h / 2 - total / 2 + 9;
  parts.push(`<text x="${x + w / 2}" y="${ty}" class="t">${esc(title)}</text>`);
  for (const l of lines) { ty += 17; parts.push(`<text x="${x + w / 2}" y="${ty}" class="d">${esc(l)}</text>`); }
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, top: y, bottom: y + h, left: x, right: x + w };
}

/** A layer band behind a row of boxes, labelled on its left edge. */
function band(y, h, label) {
  parts.push(
    `<rect x="190" y="${y}" width="${W - 210}" height="${h}" rx="10" fill="#fafafa" stroke="#d0d0d0" stroke-dasharray="5 4"/>`,
    `<text x="204" y="${y + 18}" class="band">${esc(label)}</text>`,
  );
}

/** Arrow through points, with an optional label at a given point. */
function arrow(pts, label, at, both = false) {
  const d = pts.map(([px, py], i) => `${i ? "L" : "M"}${px} ${py}`).join("");
  parts.push(`<path d="${d}" class="${both ? "a2" : "a"}"/>`);
  if (label) {
    const [lx, ly] = at;
    const w = label.length * 6.4 + 10;
    parts.push(`<rect x="${lx - w / 2}" y="${ly - 9}" width="${w}" height="18" fill="#fff"/>`, `<text x="${lx}" y="${ly}" class="l">${esc(label)}</text>`);
  }
}

parts.push(`<text x="${W / 2}" y="30" class="title">PhotoSathi System Architecture</text>`);

// Layers.
band(56, 150, "Clients");
band(236, 110, "Edge");
band(376, 190, "Application");
band(596, 150, "Data");

const web = box(330, 86, 300, 100, "Website (browser)", ["Next.js 15, React, TypeScript", "Tailwind CSS, Chrome, Edge,", "Firefox, Safari"], "#dae8fc", "#6c8ebf");
const app = box(690, 86, 300, 100, "Mobile app", ["React Native with Expo", "Android and iOS", "one shared code base"], "#dae8fc", "#6c8ebf");
const nginx = box(450, 256, 420, 70, "Nginx reverse proxy", ["HTTPS (TLS), static files, rate limits"], "#ffe6cc", "#d79b00");
const next = box(250, 406, 300, 130, "Next.js server", ["renders public pages", "(search engines can index them)", "calls the API for data"], "#d5e8d4", "#82b366");
const api = box(640, 406, 460, 130, "Django API (Uvicorn, ASGI)", ["Django REST Framework: REST endpoints", "Django Channels: WebSocket chat", "all business rules, permissions, admin"], "#d5e8d4", "#82b366");
const pg = box(300, 626, 250, 100, "PostgreSQL 16", ["accounts, bookings, reviews", "full-text search"], "#e1d5e7", "#9673a6");
const redis = box(600, 626, 220, 100, "Redis", ["channel layer for", "live chat messages"], "#e1d5e7", "#9673a6");
const media = box(870, 626, 230, 100, "Media volume", ["portfolio photos", "stored as WebP"], "#e1d5e7", "#9673a6");

// External services and the build pipeline.
const ext = box(1000, 790, 220, 96, "External services", ["Google sign-in, Gmail SMTP", "Drive / Dropbox / OneDrive", "delivery links (links only)"], "#f5f5f5", "#666");
const ci = box(20, 400, 150, 150, "GitHub", ["source code", "GitHub Actions", "runs tests on", "every push"], "#f5f5f5", "#666");

arrow([[web.cx, web.bottom], [web.cx, nginx.top]], "HTTPS", [web.cx, 221]);
arrow([[app.cx, app.bottom], [app.cx, nginx.top]], "HTTPS, WSS", [app.cx, 221]);
arrow([[nginx.cx - 120, nginx.bottom], [nginx.cx - 120, 370], [next.cx, 370], [next.cx, next.top]], "pages", [next.cx + 40, 370]);
arrow([[nginx.cx + 120, nginx.bottom], [nginx.cx + 120, 370], [api.cx, 370], [api.cx, api.top]], "/api, /ws", [api.cx + 50, 370]);
arrow([[next.right, next.cy], [api.left, api.cy]], "REST", [(next.right + api.left) / 2, next.cy - 14]);
arrow([[api.left + 18, api.bottom], [api.left + 18, 590], [pg.cx, 590], [pg.cx, pg.top]], "SQL (ORM)", [pg.cx + 80, 590], true);
arrow([[redis.cx, api.bottom], [redis.cx, redis.top]], "pub/sub", [redis.cx, 600], true);
arrow([[media.cx, api.bottom], [media.cx, media.top]], "files", [media.cx, 600], true);
arrow([[api.right, api.cy], [1150, api.cy], [1150, ext.top]], "OAuth, email", [1150, 700]);
arrow([[ci.right, ci.cy], [next.left, ci.cy]], "deploy", [210, ci.cy - 12]);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- PhotoSathi architecture. Built by docs/diagrams/architecture.mjs; edit that file, not this one. -->
  <title>PhotoSathi system architecture</title>
  <defs>
    <marker id="h" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#333"/></marker>
  </defs>
  <style>
    text { font-family: Arial, Helvetica, sans-serif; text-anchor: middle; dominant-baseline: middle; fill: #111; }
    .title { font-size: 22px; font-weight: 700; }
    .t { font-size: 15px; font-weight: 700; }
    .d { font-size: 12.5px; fill: #333; }
    .l { font-size: 11.5px; font-weight: 700; fill: #333; }
    .band { font-size: 13px; font-weight: 700; fill: #777; text-anchor: start; }
    .a { fill: none; stroke: #333; stroke-width: 1.5; marker-end: url(#h); }
    .a2 { fill: none; stroke: #333; stroke-width: 1.5; marker-end: url(#h); marker-start: url(#h); }
  </style>
  <rect width="${W}" height="${H}" fill="#fff"/>
  ${parts.join("\n  ")}
</svg>
`;
writeFileSync(join(OUT, "17-architecture.svg"), svg);
console.log("wrote 17-architecture.svg");
