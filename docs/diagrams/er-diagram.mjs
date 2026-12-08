/**
 * Builds PhotoSathi's entity relationship (ER) diagram as a PNG.
 *
 * The diagram is written in Mermaid's erDiagram language (crow's foot
 * notation) from the Django models in backend/*\/models.py: the core
 * marketplace tables with their keys and main fields. The studio
 * back-office tables (business app) are drawn in a second, smaller
 * diagram so each stays readable. Headless Microsoft Edge lays the
 * diagram out with Mermaid and saves a screenshot, driven over the Chrome
 * DevTools Protocol. Its temporary profile lives on drive F. Run:
 *
 *     node docs/diagrams/er-diagram.mjs
 *
 * Outputs 18-er-core.png and 19-er-business.png here and in
 * docs/proposal/figures. Mermaid is loaded from cdn.jsdelivr.net, so the
 * build needs internet access.
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const FIGURES = join(DIR, "..", "proposal", "figures");
const SCRATCH = "F:/CLAUDE projects/scratch/photo-app";
const PORT = 9334;
const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find(existsSync);
if (!EDGE) throw new Error("Microsoft Edge not found");

/** Core marketplace: accounts, creators, bookings, reviews, chat, projects. */
const CORE = `erDiagram
  USER {
    int id PK
    string email UK
    string role "client, creator or admin"
    bool email_verified
    string business_name
  }
  CREATOR_PROFILE {
    int id PK
    int user_id FK
    string kind "individual or studio"
    string district
    bool offers_photo_video_content_editing_drone
    int followers "self-reported"
    bool is_verified
  }
  CATEGORY {
    int id PK
    string name UK
    string slug UK
  }
  PACKAGE {
    int id PK
    int creator_id FK
    int category_id FK
    string title
    int price_npr
    string rate_type
  }
  ALBUM {
    int id PK
    int creator_id FK
    int category_id FK
    string title
  }
  PHOTO {
    int id PK
    int album_id FK
    string image "WebP"
    string caption
  }
  STUDIO_MEMBER {
    int id PK
    int studio_id FK
    int creator_id FK "optional"
    string role
    string status
  }
  FAVOURITE {
    int id PK
    int user_id FK
    int creator_id FK
  }
  BUSY_DATE {
    int id PK
    int creator_id FK
    date date
  }
  BOOKING {
    int id PK
    int client_id FK
    int creator_id FK
    int package_id FK
    int for_booking_id FK "studio crew hire"
    int project_id FK
    date_array event_dates
    int agreed_price_npr
    string status
    string delivery_link
  }
  PAYMENT {
    int id PK
    int booking_id FK
    int recorded_by_id FK
    int amount_npr
    date paid_on
    datetime confirmed_at
  }
  DELIVERABLE {
    int id PK
    int booking_id FK
    string title
    string status
  }
  REVIEW {
    int id PK
    int booking_id FK "one per booking"
    int creator_id FK
    int client_id FK
    int rating "1 to 5"
    string comment
    string reply
  }
  CONVERSATION {
    int id PK
    int client_id FK
    int creator_id FK
  }
  MESSAGE {
    int id PK
    int conversation_id FK
    int sender_id FK
    string body
    bool is_read
  }
  PROJECT {
    int id PK
    int owner_id FK
    string title
    date shoot_date
    int budget_npr
    string status
  }
  PROJECT_MESSAGE {
    int id PK
    int project_id FK
    int sender_id FK
    string body
  }
  REPORT {
    int id PK
    int reporter_id FK
    int creator_id FK
    string reason
    string status
  }
  NOTIFICATION {
    int id PK
    int user_id FK
    string text
    bool is_read
  }

  USER ||--o| CREATOR_PROFILE : "has"
  CREATOR_PROFILE }o--o{ CATEGORY : "specialises in"
  CREATOR_PROFILE ||--o{ PACKAGE : "offers"
  CATEGORY |o--o{ PACKAGE : "classifies"
  CREATOR_PROFILE ||--o{ ALBUM : "owns"
  ALBUM ||--o{ PHOTO : "contains"
  CREATOR_PROFILE ||--o{ STUDIO_MEMBER : "team of"
  USER ||--o{ FAVOURITE : "saves"
  CREATOR_PROFILE ||--o{ FAVOURITE : "saved as"
  CREATOR_PROFILE ||--o{ BUSY_DATE : "blocks"
  USER ||--o{ BOOKING : "books as client"
  CREATOR_PROFILE ||--o{ BOOKING : "is booked"
  PACKAGE |o--o{ BOOKING : "chosen in"
  BOOKING |o--o{ BOOKING : "hires crew for"
  PROJECT |o--o{ BOOKING : "groups"
  BOOKING ||--o{ PAYMENT : "has"
  BOOKING ||--o{ DELIVERABLE : "has"
  BOOKING ||--o| REVIEW : "reviewed by"
  USER ||--o{ CONVERSATION : "takes part in"
  CONVERSATION ||--o{ MESSAGE : "contains"
  USER ||--o{ PROJECT : "owns"
  PROJECT ||--o{ PROJECT_MESSAGE : "group chat"
  USER ||--o{ REPORT : "files"
  USER ||--o{ NOTIFICATION : "receives"
`;

/** Studio back office (business app): jobs, clients, money, documents. */
const BUSINESS = `erDiagram
  CREATOR_PROFILE {
    int id PK
    string kind "studio"
  }
  STUDIO_MEMBER {
    int id PK
    int studio_id FK
    string role
  }
  CLIENT {
    int id PK
    int owner_id FK
    int user_id FK "optional"
    string name
    string phone
  }
  JOB {
    int id PK
    int owner_id FK
    int client_id FK
    int booking_id FK "optional, one to one"
    date_array event_dates
    int price_npr
    string status
  }
  ASSIGNMENT {
    int id PK
    int job_id FK
    int member_id FK
    string role
    int fee_npr
  }
  TASK {
    int id PK
    int owner_id FK
    int job_id FK
    int assignee_id FK
    string title
    date due_date
  }
  TRANSACTION {
    int id PK
    int owner_id FK
    int job_id FK
    string kind "income or expense"
    int amount_npr
  }
  DOCUMENT {
    int id PK
    int owner_id FK
    int client_id FK
    int job_id FK
    string kind "quote or invoice"
    json items
  }
  STOCK_ITEM {
    int id PK
    int owner_id FK
    string name
    int quantity
  }
  BOOKING {
    int id PK
  }

  CREATOR_PROFILE ||--o{ CLIENT : "keeps"
  CREATOR_PROFILE ||--o{ JOB : "runs"
  CLIENT ||--o{ JOB : "orders"
  BOOKING |o--o| JOB : "becomes"
  JOB ||--o{ ASSIGNMENT : "staffed by"
  STUDIO_MEMBER ||--o{ ASSIGNMENT : "works on"
  CREATOR_PROFILE ||--o{ STUDIO_MEMBER : "employs"
  JOB ||--o{ TASK : "has"
  STUDIO_MEMBER |o--o{ TASK : "assigned"
  JOB ||--o{ TRANSACTION : "money for"
  CLIENT ||--o{ DOCUMENT : "receives"
  JOB |o--o{ DOCUMENT : "billed by"
  CREATOR_PROFILE ||--o{ STOCK_ITEM : "owns"
`;

const page = (src) => `<!doctype html><html><head><meta charset="utf-8">
<style>body{margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif} #d{display:inline-block;padding:16px}</style>
<script src="https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js"></script></head>
<body><div id="d"><pre class="mermaid">${src.replace(/</g, "&lt;")}</pre></div>
<script>mermaid.initialize({ startOnLoad: false, theme: "neutral", er: { layoutDirection: "TB", fontSize: 14, useMaxWidth: false } });
mermaid.run().then(() => { document.title = "ready"; });</script></body></html>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(join(SCRATCH, "edge-profile-er"), { recursive: true });
const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${PORT}`, `--user-data-dir=${SCRATCH}/edge-profile-er`, "about:blank"], { stdio: "ignore" });
try {
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ }
  }
  if (!target) throw new Error("Edge did not start");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let next = 1;
  const waiting = new Map();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = next++;
    waiting.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 2400, height: 1600, deviceScaleFactor: 2, mobile: false });

  for (const [name, src] of [["18-er-core", CORE], ["19-er-business", BUSINESS]]) {
    const html = join(SCRATCH, `${name}.html`);
    writeFileSync(html, page(src));
    await send("Page.navigate", { url: pathToFileURL(html).href });
    for (let i = 0; i < 60; i++) {
      await sleep(250);
      const { result } = await send("Runtime.evaluate", { expression: "document.title" });
      if (result.value === "ready") break;
    }
    // Crop to the drawn diagram.
    const { result } = await send("Runtime.evaluate", {
      expression: "JSON.stringify(document.getElementById('d').getBoundingClientRect())",
    });
    const r = JSON.parse(result.value);
    const { data } = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 },
    });
    const out = join(DIR, `${name}.png`);
    writeFileSync(out, Buffer.from(data, "base64"));
    copyFileSync(out, join(FIGURES, `${name}.png`));
    console.log(`png ${name} (${Math.round(r.width)}x${Math.round(r.height)})`);
  }
  ws.close();
} finally {
  edge.kill();
}
