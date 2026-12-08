/**
 * Captures screenshots of the running PhotoSathi website for the
 * proposal's UI/UX appendix, at a desktop size and at a phone size.
 *
 * Needs the development stack running with demo data:
 *     docker compose up -d
 *     docker compose exec backend python manage.py seed_demo
 * Then run:
 *     node docs/proposal/screenshots.mjs
 *
 * Headless Microsoft Edge is driven over the Chrome DevTools Protocol, so
 * each page can be shown at a true phone size (mobile emulation) and the
 * first-visit welcome popup can be marked as seen before the page loads.
 * Pictures are saved as docs/proposal/figures/ui-<name>.png. Edge's
 * profile goes in a temporary folder on drive F, never on drive C.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "figures");
const SITE = "http://localhost:3000";
const API = "http://localhost:8000/api/v1";
const PROFILE = "F:/CLAUDE projects/scratch/photo-app/edge-profile";
const PORT = 9333;
const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find(existsSync);
if (!EDGE) throw new Error("Microsoft Edge not found");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A demo creator, so the profile page has a full portfolio.
const list = await (await fetch(`${API}/creators/?page_size=20`)).json();
const creator = list.results[0];

const DESKTOP = { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };
const SHOTS = [
  ["home-desktop", "/", DESKTOP],
  ["search-desktop", "/creators", DESKTOP],
  ["profile-desktop", `/creators/${creator.id}`, DESKTOP],
  ["influencers-desktop", "/influencers", DESKTOP],
  ["available-desktop", "/available", DESKTOP],
  ["login-desktop", "/login", DESKTOP],
  ["home-phone", "/", PHONE],
  ["search-phone", "/creators", PHONE],
  ["profile-phone", `/creators/${creator.id}`, PHONE],
];

mkdirSync(PROFILE, { recursive: true });
const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, "about:blank"], { stdio: "ignore" });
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
    const msg = JSON.parse(e.data);
    if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
  });
  /** Send one DevTools command and wait for its reply. */
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = next++;
    waiting.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send("Page.enable");
  // Mark the welcome popup as already seen, before any page script runs.
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: "try { localStorage.setItem('photosathi:welcome-seen', '1'); } catch (e) {}",
  });
  for (const [name, path, size] of SHOTS) {
    await send("Emulation.setDeviceMetricsOverride", size);
    await send("Emulation.setTouchEmulationEnabled", { enabled: size.mobile });
    await send("Page.navigate", { url: SITE + path });
    await sleep(6000); // let the page fetch its data and load its photos
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(DIR, `ui-${name}.png`), Buffer.from(data, "base64"));
    console.log("shot", name, path);
  }
  ws.close();
} finally {
  edge.kill();
}
