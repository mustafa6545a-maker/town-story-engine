/** Clicks through the demo in a real browser. Start the app first: npm run build && npm start -- -p 3100 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch {
  console.error("Install Playwright first: npm i -D playwright && npx playwright install chromium");
  process.exit(1);
}
const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS;
const PAGES = ["/app", "/app/leads", "/app/leads/new", "/app/conversations", "/app/calls", "/app/bookings", "/app/receptionist", "/app/analytics", "/app/settings", "/app/billing"];
const problems = [];

const browser = await chromium.launch();

async function session(viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && problems.push(`${page.url()}: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.message}`));
  return page;
}
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
async function noOverflow(page, label) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (extra > 1) problems.push(`${label}: page scrolls sideways by ${extra}px`);
}

for (const [size, viewport] of [["desktop", { width: 1360, height: 900 }], ["tablet", { width: 768, height: 1000 }], ["mobile", { width: 375, height: 800 }]]) {
  const page = await session(viewport);
  for (const path of ["/", "/privacy", "/terms", "/login", "/signup", "/forgot-password"]) {
    await page.goto(BASE + path);
    await noOverflow(page, `${size} ${path}`);
  }
  await page.goto(BASE + "/");
  await page.waitForTimeout(500);
  await shot(page, `${size}-landing`);
  await page.goto(BASE + "/demo");
  await page.waitForURL("**/app");
  for (const path of PAGES) {
    const res = await page.goto(BASE + path);
    assert.equal(res.status(), 200, `${path} status`);
    await page.locator("h1").first().waitFor();
    await noOverflow(page, `${size} ${path}`);
    await shot(page, `${size}${path.replaceAll("/", "-")}`);
  }
}

// The main journey, on a phone.
const page = await session({ width: 390, height: 844 });
await page.goto(BASE + "/demo");
await page.getByRole("button", { name: "Simulate a missed call" }).click();
await page.getByText("Result: Text sent").waitFor();

await page.goto(BASE + "/app/conversations");
await page.locator("main ul li a").first().click();
await page.waitForURL(/conversations\/[0-9a-f-]{36}/);
const say = async (text, expected) => {
  await page.getByLabel("Reply as the customer").fill(text);
  await page.getByRole("button", { name: "Receive this text" }).click();
  await page.getByText(expected).first().waitFor();
};
await say("My kitchen tap is leaking badly", "What's your postcode");
await say("LS6 3HN", "Could I take your name?");
await say("Jo Bloggs", "passed those details to the team");
await shot(page, "journey-conversation");
await page.getByRole("button", { name: "Take over" }).click();
await page.getByRole("button", { name: "Hand back to assistant" }).waitFor();
await page.getByLabel("Your reply").fill("Hi Jo, Sam here. I'll ring you at lunch.");
await page.getByRole("button", { name: "Send text" }).click();
await page.getByText("Sent.", { exact: true }).waitFor();

await page.goto(BASE + "/app/leads?q=jo+bloggs");
await page.getByRole("link", { name: /Jo Bloggs/ }).first().click();
await page.waitForURL(/leads\/[0-9a-f-]{36}/);
await page.getByLabel("Lead status").selectOption("quoted");
await page.getByText("Marked quoted.").waitFor();
await page.getByText("Quote follow-up").waitFor();
await page.getByLabel("Estimated value").fill("£180");
await page.getByRole("button", { name: "Save changes" }).click();
await page.getByText("Lead saved.").waitFor();
await page.getByLabel("New note").fill("Has a dog. Ring the side door.");
await page.getByRole("button", { name: "Add note" }).click();
await page.getByText("Note added.").waitFor();
await shot(page, "journey-lead");

// STOP must block further texts.
await page.goto(BASE + "/app/conversations");
await page.locator("main ul li a").first().click();
await page.waitForURL(/conversations\/[0-9a-f-]{36}/);
await page.getByLabel("Reply as the customer").fill("STOP");
await page.getByRole("button", { name: "Receive this text" }).click();
await page.getByText("This customer replied STOP").waitFor();
assert.equal(await page.getByRole("button", { name: "Send text" }).count(), 0);

await page.goto(BASE + "/app/leads/new");
await page.getByLabel("Phone", { exact: true }).fill("123");
await page.getByRole("button", { name: "Add lead" }).click();
await page.getByText("Enter a valid phone number").waitFor();
await page.getByLabel("Phone", { exact: true }).fill("07700 900777");
await page.getByLabel("Customer name").fill("Manual Person");
await page.getByRole("button", { name: "Add lead" }).click();
await page.waitForURL(/leads\/[0-9a-f-]{36}/);

await page.goto(BASE + "/app/bookings");
await page.getByRole("button", { name: "Accept" }).first().click();
await page.getByText("Accepted", { exact: true }).nth(1).waitFor();

await page.goto(BASE + "/app/receptionist");
await page.getByLabel("Missed-call message").fill("Sorry we missed you, this is {business}. What do you need?");
await page.getByRole("button", { name: "Save" }).nth(1).click();
await page.getByText("Saved.", { exact: true }).waitFor();

await page.getByRole("button", { name: "Open menu" }).click();
await page.getByRole("dialog").getByRole("link", { name: "Analytics" }).click();
await page.waitForURL("**/app/analytics");

const csv = await page.request.get(BASE + "/api/export/leads");
assert.equal(csv.status(), 200);
assert.match(await csv.text(), /Manual Person/);

await browser.close();
if (problems.length) {
  console.error("Problems found:\n" + [...new Set(problems)].join("\n"));
  process.exit(1);
}
console.log("Browser checks passed.");
