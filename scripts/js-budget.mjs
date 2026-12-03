// JS budget check. Run against a production build with the local database seeded:
//   npm run build && npm run start -- -p 3100   (in another terminal)
//   npm run check:js   (PW_CHROMIUM_PATH=/path/to/chromium if Playwright has no browser of its own)
// Counts every script a phone downloads before a screen finishes loading (gzipped)
// and fails if a screen goes over its limit. React + Next.js alone are ~137 KB.
// V=1 lists each file.
import { chromium, devices } from "@playwright/test";
import zlib from "node:zlib";

const BASE = process.argv[2] || "http://localhost:3100";
// Limits in KB. The goal is 150 everywhere; screens with more on them get a
// little room, set just above what they weigh now, so any growth is caught.
// (+~2 KB in Dec 2026 for the in-app error screen that keeps the menu and
// re-fetches the page on "try again".)
const BUDGET = { "/welcome": 151, "/login": 155, "/today": 165, "/seats": 183, "/students": 165, "/fees": 171, "/more": 160 };
const routes = process.argv[3] ? process.argv[3].split(",") : Object.keys(BUDGET);
const phone = devices["Pixel 7"];

const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
const owner = await browser.newContext(phone);
const page = await owner.newPage();
await page.goto(BASE + "/login", { waitUntil: "networkidle" });
// The login server allows one code per number per second: retry if the code box doesn't come.
const send = page.getByRole("button", { name: /कोड भेजें|Send code/ });
for (let i = 0; i < 6 && !(await page.locator("#code").isVisible()); i++) {
  await page.locator("#phone").fill("9999900001");
  if (await send.isEnabled()) await send.click();
  await page.locator("#code").waitFor({ timeout: 3000 }).catch(() => {});
}
await page.locator("#code").fill("123456");
await page.waitForURL("**/today");
const cookies = await owner.cookies();

const sizes = new Map();
let over = false;
for (const route of routes) {
  const ctx = await browser.newContext(phone);
  if (route !== "/welcome" && route !== "/login") await ctx.addCookies(cookies);
  const q = await ctx.newPage();
  await q.goto(BASE + route, { waitUntil: "load" });
  await q.waitForLoadState("networkidle");
  // A screen that bounced elsewhere (e.g. logged out) would be measured wrongly.
  const landed = new URL(q.url()).pathname;
  if (landed !== route) throw new Error(`${route} opened ${landed} instead; is the owner test login working?`);
  // Scripts fetched before the page finished loading (not ones fetched later, when idle).
  const files = await q.evaluate(() => {
    const end = performance.timing.loadEventEnd - performance.timing.navigationStart;
    const js = performance.getEntriesByType("resource").filter((e) => e.name.endsWith(".js") && e.startTime <= end);
    return [...new Set(js.map((e) => new URL(e.name).pathname))];
  });
  await ctx.close();

  let total = 0;
  for (const f of files) {
    if (!sizes.has(f)) sizes.set(f, zlib.gzipSync(Buffer.from(await (await fetch(BASE + f)).arrayBuffer()), { level: 9 }).length);
    total += sizes.get(f);
  }
  const kb = total / 1024;
  const limit = BUDGET[route] ?? 150;
  if (kb > limit) over = true;
  console.log(`${route.padEnd(10)} ${String(files.length).padStart(2)} files ${kb.toFixed(1).padStart(6)} KB  (limit ${limit})${kb > limit ? "  OVER" : ""}`);
  if (process.env.V)
    for (const f of [...files].sort((a, b) => sizes.get(b) - sizes.get(a))) console.log("   ", (sizes.get(f) / 1024).toFixed(1).padStart(5), f.split("/").pop());
}
await browser.close();
process.exitCode = over ? 1 : 0;
