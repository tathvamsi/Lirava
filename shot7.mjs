import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const S = process.env.S; const sess = JSON.parse(readFileSync(`${S}/sess1.json`, "utf8"));
const WEB = "http://localhost:3200";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const logs = [];
page.on("response", (r) => { if (r.status() >= 400) logs.push(`HTTP ${r.status()} ${r.url().slice(0, 100)}`); });
page.on("pageerror", (e) => logs.push("pageerror: " + e.message.slice(0, 200)));
await page.goto(`${WEB}/login`);
await page.locator('input[type="email"]').fill(sess.email);
await page.locator('input[type="password"]').fill("Password123!Secure");
await page.locator('button[type="submit"]').click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
await page.goto(`${WEB}/matters/${sess.matterId}`, { waitUntil: "load" });
await page.waitForTimeout(4000);
// side question: pick victim side if the dialog shows
const dlgSide = page.getByText("Which side are we on");
if (await dlgSide.count()) { await page.screenshot({ path: `${S}/f0-side.png` }); await page.getByRole("button", { name: /Decide later/ }).click().catch(() => {}); await page.waitForTimeout(800); }
await page.getByRole("button", { name: "Approve" }).click().catch(() => console.log("no approve"));
await page.waitForTimeout(2000);
await page.getByRole("link", { name: /Documents/ }).first().click().catch(() => console.log("no docs link"));
await page.waitForTimeout(3500);
console.log(page.url());
await page.screenshot({ path: `${S}/f1-docs.png`, fullPage: true });
console.log((await page.locator("main").innerText()).slice(0, 700));
console.log(logs.join("\n") || "no errors");
await browser.close();
