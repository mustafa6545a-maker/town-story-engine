/**
 * Real accounts, database and signed webhooks. Needs local Supabase (npm run db:start), the app on :3100
 * built with .env.local, and Twilio values that are NOT real (texts must fail, never send).
 */
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const BASE = env.NEXT_PUBLIC_APP_URL;
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const run = String(Date.now()).slice(-7);
const email = `owner-${run}@example.com`, password = "correct-horse-battery";
const number = `+44790${run}`, caller = `+44791${run}`;
const problems = [];

const browser = await chromium.launch();
const newPage = async () => {
  const page = await (await browser.newContext()).newPage();
  page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.message}`));
  return page;
};
const page = await newPage();

// Protected routes.
await page.goto(`${BASE}/app/leads`);
assert.match(page.url(), /\/login\?next=/, "signed-out visitors are sent to sign in");

// Sign up and onboard.
await page.goto(`${BASE}/signup`);
await page.getByRole("button", { name: "Create account" }).click();
await page.getByText("Enter your name").waitFor();
await page.getByLabel("Your name").fill("Robin Owner");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: "Create account" }).click();
await page.waitForURL("**/onboarding");
await page.getByLabel("Business name").fill("Robin Roofing");
await page.getByLabel("Business phone").fill("07700 900123");
await page.getByLabel("Business postcode").fill("nonsense");
await page.getByLabel("Category").selectOption("roofer");
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Finish setup" }).click();
await page.getByText("Enter a full UK postcode").waitFor();
await page.getByLabel("Business postcode").fill("ls14ap");
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Finish setup" }).click();
await page.waitForURL(/\/app(\?|$)/);
await page.getByText("No leads yet").waitFor();

// Claim a number from the pool.
await admin.from("phone_numbers").delete().is("business_id", null);
await admin.from("phone_numbers").insert({ number });
await page.goto(`${BASE}/app/settings`);
await page.getByRole("button", { name: "Get my number" }).click();
await page.getByText(`0${number.slice(3, 7)} ${number.slice(7)}`).waitFor();
const { data: biz } = await admin.from("businesses").select("id").eq("twilio_number", number).single();

// Signed Twilio webhooks.
async function twilio(path, params, { sign = true } = {}) {
  const url = `${BASE}/api/twilio/${path}`;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const signature = sign ? createHmac("sha1", env.TWILIO_AUTH_TOKEN).update(data).digest("base64") : "wrong";
  const res = await fetch(url, { method: "POST", headers: { "x-twilio-signature": signature }, body: new URLSearchParams(params) });
  return { status: res.status, body: await res.text() };
}
assert.equal((await twilio("voice", { To: number, From: caller, CallSid: `CA${run}` }, { sign: false })).status, 403, "unsigned webhooks are refused");
let r = await twilio("voice", { To: number, From: caller, CallSid: `CA${run}` });
assert.equal(r.status, 200);
assert.match(r.body, /<Dial [^>]*timeout="20"[^>]*><Number url="[^"]*voice\/whisper">\+447700900123</);
assert.match((await twilio("voice/whisper", { CallSid: "child" })).body, /<Gather numDigits="1"/);

// Answered call: key pressed, so no text and no lead.
await twilio("voice", { To: number, From: "+447700900555", CallSid: `CB${run}` });
await twilio("voice/accept", { ParentCallSid: `CB${run}`, Digits: "1" });
await twilio("voice/action", { To: number, CallSid: `CB${run}`, DialCallStatus: "completed" });
let { data: calls } = await admin.from("calls").select("*").eq("twilio_call_sid", `CB${run}`).single();
assert.equal(calls.status, "answered");
assert.equal((await admin.from("leads").select("id").eq("business_id", biz.id)).data.length, 0);

// Voicemail "answers" but nobody presses a key: still missed. The text then fails because the keys are fake.
r = await twilio("voice/action", { To: number, CallSid: `CA${run}`, DialCallStatus: "completed" });
assert.equal(r.status, 200);
assert.match(r.body, /Please try again later/, "never claims a text was sent when it was not");
({ data: calls } = await admin.from("calls").select("*").eq("twilio_call_sid", `CA${run}`).single());
assert.equal(calls.status, "missed");
assert.equal(calls.auto_reply, "failed");
const { data: msgs } = await admin.from("messages").select("status,error").eq("business_id", biz.id);
assert.deepEqual(msgs.map((m) => m.status), ["failed"]);

// A customer texts in.
assert.equal((await twilio("sms", { To: number, From: caller, Body: "There's water coming through my ceiling", MessageSid: `SM${run}`, NumMedia: "0" })).status, 200);
await twilio("sms", { To: number, From: caller, Body: "There's water coming through my ceiling", MessageSid: `SM${run}`, NumMedia: "0" });
const { data: lead } = await admin.from("leads").select("*").eq("business_id", biz.id).single();
assert.equal(lead.urgency, "emergency");
assert.equal((await admin.from("messages").select("id").eq("business_id", biz.id).eq("direction", "inbound")).data.length, 1, "duplicate webhooks are ignored");

await page.goto(`${BASE}/app/leads/${lead.id}`);
await page.getByText("water coming through my ceiling").first().waitFor();
await page.getByText("Not sent").first().waitFor();

// Customer's private link: photo and booking request.
const token = randomBytes(18).toString("base64url");
await admin.from("customer_links").insert({ business_id: biz.id, lead_id: lead.id, token_hash: createHash("sha256").update(token).digest("hex"), expires_at: new Date(Date.now() + 86_400_000).toISOString() });
const customer = await newPage();
await customer.setViewportSize({ width: 375, height: 800 });
await customer.goto(`${BASE}/r/${token}`);
await customer.getByRole("heading", { name: "Robin Roofing" }).waitFor();
const upload = (name, mimeType, buffer) => customer.locator("input[type=file]").setInputFiles({ name, mimeType, buffer });
await upload("evil.jpg", "image/jpeg", Buffer.from("<script>alert(1)</script>"));
await customer.getByText("Only JPEG, PNG or WebP").waitFor();
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpiEAAAAABJRU5ErkJggg==", "base64");
await upload("roof.png", "image/png", png);
await customer.getByText("Photo sent").waitFor();
const when = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10) + "T10:00";
await customer.getByLabel("Preferred date and time").fill(when);
await customer.getByRole("button", { name: "Send request" }).click();
await customer.getByText("It is not booked until the business accepts it").waitFor();
await customer.goto(`${BASE}/r/${"x".repeat(24)}`);
await customer.getByText("This link isn't available").waitFor();

const { data: photo } = await admin.from("lead_photos").select("id").eq("lead_id", lead.id).single();
assert.equal((await fetch(`${BASE}/api/photos/${photo.id}`)).status, 401, "photos need sign-in");
const got = await page.request.get(`${BASE}/api/photos/${photo.id}`);
assert.equal(got.status(), 200);
assert.equal(got.headers()["content-type"], "image/png");

await page.goto(`${BASE}/app/bookings`);
await page.getByText("Requested, not confirmed").waitFor();
await page.getByRole("button", { name: "Accept" }).click();
await page.getByText("Accepted", { exact: true }).waitFor();

// STOP.
await twilio("sms", { To: number, From: caller, Body: "Stop", MessageSid: `SS${run}` });
const { data: contact } = await admin.from("contacts").select("opted_out_at").eq("business_id", biz.id).eq("phone", caller).single();
assert.ok(contact.opted_out_at);

// Cron and Stripe endpoints refuse strangers.
assert.equal((await fetch(`${BASE}/api/cron`)).status, 401);
assert.equal((await fetch(`${BASE}/api/cron`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } })).status, 200);
assert.equal((await fetch(`${BASE}/api/stripe/webhook`, { method: "POST", body: "{}", headers: { "stripe-signature": "no" } })).status, 400);

// A second business can't see any of it.
const other = await newPage();
await other.goto(`${BASE}/signup`);
await other.getByLabel("Your name").fill("Casey Other");
await other.getByLabel("Email").fill(`other-${run}@example.com`);
await other.getByLabel("Password").fill(password);
await other.getByRole("button", { name: "Create account" }).click();
await other.waitForURL("**/onboarding");
await other.getByLabel("Business name").fill("Casey Cleaning");
await other.getByLabel("Business phone").fill("07700 900124");
await other.getByLabel("Business postcode").fill("LS2 7UE");
await other.getByRole("button", { name: "Continue" }).click();
await other.getByRole("button", { name: "Continue" }).click();
await other.getByRole("button", { name: "Finish setup" }).click();
await other.waitForURL(/\/app(\?|$)/);
// The page streams behind a loading screen, so check what is shown, not the status code.
await other.goto(`${BASE}/app/leads/${lead.id}`);
await other.getByText(/not found|can.t find|doesn.t exist/i).first().waitFor();
assert.doesNotMatch(await other.content(), /water coming through/);
assert.equal((await other.request.get(`${BASE}/api/photos/${photo.id}`)).status(), 404);

// Invite a colleague.
await page.goto(`${BASE}/app/settings`);
await page.getByLabel("Colleague's email").fill(`mate-${run}@example.com`);
await page.getByRole("button", { name: "Create invite" }).click();
const link = await page.getByLabel("Invite link").inputValue();
const mate = await newPage();
await mate.goto(link);
await mate.getByRole("link", { name: "Create account" }).click();
await mate.waitForURL("**/signup**");
await mate.getByLabel("Your name").fill("Mo Mate");
await mate.getByLabel("Email").fill(`mate-${run}@example.com`);
await mate.getByLabel("Password").fill(password);
await mate.getByRole("button", { name: "Create account" }).click();
await mate.waitForURL("**/invite/**");
await mate.getByRole("button", { name: "Accept invite" }).click();
await mate.getByText("You've joined").waitFor();
await mate.goto(`${BASE}/app/settings`);
await mate.getByText("Only owners and admins can change these.").first().waitFor();

// Sign out, then back in.
await page.getByRole("button", { name: "Sign out" }).click();
await page.waitForURL("**/login");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill("wrong-password-here");
await page.getByRole("button", { name: "Sign in" }).click();
await page.getByText("Email or password is incorrect").waitFor();
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(/\/app(\?|$)/);
await page.goto(`${BASE}/app/billing`);
await page.getByText("Free trial").waitFor();

await browser.close();
assert.deepEqual(problems, []);
console.log("Live checks passed.");
