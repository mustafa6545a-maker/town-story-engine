import { beforeEach, describe, expect, it, vi } from "vitest";
import { one } from "@/lib/data/db";
import { MemoryDb } from "@/lib/data/memory";
import { SAFE_FALLBACK } from "@/lib/domain/rules";
import { DEFAULT_HOURS } from "@/lib/domain/time";
import { syncSubscription } from "@/lib/server/billing";
import { loadAccount, type Account } from "@/lib/services/account";
import { finishCall, recordIncomingCall } from "@/lib/services/calls";
import type { Deps, ReceptionistOutput, SmsResult } from "@/lib/services/deps";
import { processFollowUps } from "@/lib/services/followups";
import { receiveSms } from "@/lib/services/inbound";
import { retryFailedMessages } from "@/lib/services/messaging";
import { runReceptionist } from "@/lib/services/receptionist";

const BID = "biz";
const CALLER = "+447700900111";
let clock: Date, db: MemoryDb, account: Account, sent: { to: string; body: string }[], next: SmsResult[], aiReply: Partial<ReceptionistOutput>, deps: Deps;
const later = (hours: number) => (clock = new Date(clock.getTime() + hours * 3_600_000));
const reload = async () => (account = (await loadAccount(db, BID))!);

beforeEach(async () => {
  clock = new Date("2026-01-05T10:00:00Z"); // a Monday morning
  db = new MemoryDb(() => clock);
  sent = [];
  next = [];
  aiReply = {};
  deps = {
    db, appUrl: "https://app.example", now: () => clock,
    sms: { send: async (m) => { const r = next.shift() ?? { ok: true as const, sid: `SM${sent.length + 1}` }; if (r.ok) sent.push(m); return r; } },
    ai: { respond: async () => ({ reply: "What's your postcode?", customer_name: null, postcode: null, email: null, service: null, job_description: null, urgency: "unknown", preferred_time: null, ask_for_photos: false, needs_human: false, summary: "", ...aiReply }) },
  };
  await db.insert("businesses", { id: BID, name: "Alpha", owner_name: "Al", email: "a@example.com", phone: "+447700900000", category: "plumber", postcode: "LS1 4AP", twilio_number: "+447700900999" });
  await db.insert("business_settings", {
    business_id: BID, auto_reply_enabled: true, call_mode: "ring_first", call_screening: true, ring_seconds: 20, opening_hours: DEFAULT_HOURS, send_outside_hours: true,
    cooldown_minutes: 240, missed_call_message: "Sorry we missed you, {business}", out_of_hours_message: "We're closed, {business}", response_style: "friendly",
    ai_enabled: true, ai_instructions: "", service_area: "", emergency_available: true, emergency_instructions: "", owner_alerts_sms: false,
    no_reply_follow_up: true, no_reply_hours: 24, owner_reminder: false, owner_reminder_hours: 4, quote_follow_up: true, quote_follow_up_days: 3,
  });
  await db.insert("subscriptions", { business_id: BID, plan: "professional", status: "active", stripe_subscription_id: "sub_1", stripe_customer_id: "cus_1", trial_ends_at: null });
  await reload();
});

async function missedCall(sid: string, from: string | null = CALLER) {
  await recordIncomingCall(deps, BID, sid, from);
  return finishCall(deps, account, sid, { dialStatus: "no-answer" });
}
const text = (body: string, sid: string) => receiveSms(deps, account, { from: CALLER, body, sid });

describe("missed calls", () => {
  it("sends one text, however many times Twilio repeats itself or the caller rings", async () => {
    expect((await missedCall("CA1"))?.auto_reply).toBe("sent");
    await finishCall(deps, account, "CA1", { dialStatus: "no-answer" });
    await recordIncomingCall(deps, BID, "CA1", CALLER);
    expect((await missedCall("CA2"))?.auto_reply).toBe("cooldown");
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toBe("Sorry we missed you, Alpha\n\nReply STOP to opt out.");
    expect(await db.count("leads")).toBe(1);
  });
  it("texts again after the cooldown", async () => {
    await missedCall("CA1");
    later(5);
    expect((await missedCall("CA2"))?.auto_reply).toBe("sent");
  });
  it("does not text withheld numbers or landlines", async () => {
    expect((await missedCall("CA1", null))?.auto_reply).toBe("withheld");
    expect((await missedCall("CA2", "+441134960000"))?.auto_reply).toBe("not_mobile");
    expect(sent).toHaveLength(0);
  });
  it("respects the off switch and closed hours", async () => {
    await db.update("business_settings", { business_id: BID }, { auto_reply_enabled: false });
    await reload();
    expect((await missedCall("CA1"))?.auto_reply).toBe("disabled");
    await db.update("business_settings", { business_id: BID }, { auto_reply_enabled: true, send_outside_hours: false });
    await reload();
    later(12);
    expect((await missedCall("CA2"))?.auto_reply).toBe("outside_hours");
    expect(sent).toHaveLength(0);
  });
  it("retries a temporary failure, at most three times in all", async () => {
    next = Array.from({ length: 5 }, () => ({ ok: false as const, error: "busy", retryable: true }));
    expect((await missedCall("CA1"))?.auto_reply).toBe("failed");
    for (let i = 0; i < 5; i++) { later(1); await retryFailedMessages(deps); }
    expect(next).toHaveLength(2);
    expect((await db.select("messages"))[0]).toMatchObject({ status: "failed", attempts: 3, next_retry_at: null });
  });
});

describe("opting out", () => {
  it("never texts a customer again after STOP, until they send START", async () => {
    await missedCall("CA1");
    expect((await text("STOP", "IN1")).status).toBe("opted_out");
    later(48);
    await processFollowUps(deps);
    expect((await missedCall("CA2"))?.auto_reply).toBe("opted_out");
    expect(sent).toHaveLength(1);
    await text("START", "IN2");
    expect((await missedCall("CA3"))?.auto_reply).toBe("sent");
  });
});

describe("follow-ups", () => {
  it("nudges once if the customer has not replied", async () => {
    await missedCall("CA1");
    later(25);
    await processFollowUps(deps);
    await processFollowUps(deps);
    expect(sent).toHaveLength(2);
  });
  it("stays quiet if they replied", async () => {
    await missedCall("CA1");
    await text("Leaking tap", "IN1");
    later(25);
    await processFollowUps(deps);
    expect(sent).toHaveLength(1);
  });
  it("waits for opening hours instead of texting at night", async () => {
    await missedCall("CA1");
    later(36); // 22:00 the next day
    await processFollowUps(deps);
    expect(sent).toHaveLength(1);
    expect((await db.select("follow_ups"))[0].status).toBe("pending");
  });
});

describe("AI receptionist guardrails", () => {
  async function ask(body = "My tap is leaking", sid = "IN1") {
    const r = await text(body, sid);
    if (r.status !== "stored" || !r.wantsAi) throw new Error("expected the assistant to be asked");
    return runReceptionist(deps, account, r.conversation.id, r.message.id);
  }
  it("saves what it learned", async () => {
    aiReply = { postcode: "ls63hn", job_description: "Leaking tap", urgency: "normal" };
    expect(await ask()).toMatchObject({ replied: true, blocked: false });
    expect((await db.select("leads"))[0]).toMatchObject({ postcode: "LS6 3HN", status: "qualified", urgency: "normal" });
  });
  it("replaces a price or a promise with a safe message and asks for a human", async () => {
    aiReply = { reply: "It'll be £80 and we'll be there at 3." };
    expect(await ask()).toMatchObject({ blocked: true });
    expect(sent.at(-1)!.body).toContain(SAFE_FALLBACK);
    expect(sent.at(-1)!.body).not.toContain("£80");
    expect((await db.select("conversations"))[0].needs_attention).toBe(true);
  });
  it("treats a time as a request, never a booking", async () => {
    aiReply = { preferred_time: "2026-01-09T10:00:00+00:00" };
    await ask();
    expect((await db.select("bookings"))[0].status).toBe("requested");
    expect(sent.at(-1)!.body).toContain("isn't booked until");
  });
  it("says nothing if the owner took over while it was thinking", async () => {
    deps.ai = { respond: async () => { await db.update("conversations", {}, { mode: "human" }); return { reply: "Hi" } as ReceptionistOutput; } };
    expect(await ask()).toMatchObject({ replied: false, reason: "taken_over" });
    expect(sent).toHaveLength(0);
  });
  it("hands over to the owner when the AI service fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    deps.ai = { respond: async () => { throw new Error("down"); } };
    expect(await ask()).toMatchObject({ replied: false, reason: "ai_error" });
    expect(sent).toHaveLength(0);
  });
  it("sends fixed safety advice for a gas smell without using AI", async () => {
    const r = await text("I can smell gas", "IN1");
    expect(r).toMatchObject({ status: "stored", wantsAi: false });
    expect(sent[0].body).toContain("0800 111 999");
  });
});

describe("billing sync", () => {
  const stripe = (over: Record<string, unknown>) => ({
    subscriptions: { retrieve: async () => ({ id: "sub_1", customer: "cus_1", status: "active", metadata: {}, cancel_at_period_end: false, cancel_at: null, items: { data: [{ current_period_end: 1_800_000_000, price: { id: "price_business" } }] }, ...over }) },
  }) as never;
  it("copies the plan and status from Stripe", async () => {
    vi.stubEnv("STRIPE_PRICE_BUSINESS", "price_business");
    await syncSubscription(stripe({}), db, "sub_1");
    expect(await one(db, "subscriptions", { business_id: BID })).toMatchObject({ plan: "business", status: "active" });
  });
  it("ignores an old cancelled subscription once a newer one is in use", async () => {
    await syncSubscription(stripe({ id: "sub_old", status: "canceled" }), db, "sub_old");
    expect((await one(db, "subscriptions", { business_id: BID }))!.status).toBe("active");
  });
});
