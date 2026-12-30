import { describe, expect, it } from "vitest";
import { entitlements, TRIAL_SMS_LIMIT } from "@/lib/domain/plans";
import { breaksReplyRules, detectEmergency, isMissedCall, optCommand, sniffImage } from "@/lib/domain/rules";
import { canSendFollowUp, DEFAULT_HOURS, isOpen, londonToIso } from "@/lib/domain/time";
import type { Subscription } from "@/lib/domain/types";
import { isDialable, isUkMobile, normalizePhone, normalizePostcode } from "@/lib/domain/uk";

describe("was the call missed?", () => {
  const call = (screening: boolean, accepted: boolean, dialStatus: string, bridged?: string) => isMissedCall({ screening, accepted, dialStatus, bridged });
  it("with screening, only a key press counts as answered", () => {
    expect(call(true, false, "completed")).toBe(true);
    expect(call(true, true, "completed")).toBe(false);
  });
  it("without screening, a connected call counts as answered", () => {
    expect(call(false, false, "completed")).toBe(false);
    expect(call(false, false, "completed", "false")).toBe(true);
    for (const s of ["no-answer", "busy", "failed", "canceled"]) expect(call(false, false, s)).toBe(true);
  });
});

describe("UK numbers and postcodes", () => {
  it("normalises the ways people type numbers", () => {
    for (const n of ["07700 900123", "+44 (0)7700 900123", "0044 7700900123", "07700-900-123"]) expect(normalizePhone(n)).toBe("+447700900123");
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("anonymous")).toBeNull();
  });
  it("knows mobiles from landlines and refuses premium or overseas numbers", () => {
    expect(isUkMobile("+447700900123")).toBe(true);
    expect(isUkMobile("+441134960000")).toBe(false);
    expect(isDialable("+441134960000")).toBe(true);
    expect(isDialable("+449098790000")).toBe(false);
    expect(isDialable("+12025550100")).toBe(false);
  });
  it("tidies postcodes", () => {
    expect(normalizePostcode("ls14ap")).toBe("LS1 4AP");
    expect(normalizePostcode("nonsense")).toBeNull();
  });
});

describe("opting out", () => {
  it("understands STOP and START, but not ordinary sentences", () => {
    expect(optCommand(" Stop. ")).toBe("stop");
    expect(optCommand("UNSUBSCRIBE")).toBe("stop");
    expect(optCommand("start")).toBe("start");
    expect(optCommand("please stop the leak")).toBeNull();
  });
});

describe("reply guardrails", () => {
  it.each([
    "That will be £80", "About 50 quid", "Your booking is confirmed", "I've booked you in for Tuesday", "You're all set",
    "We'll be there at 3", "Someone will arrive within an hour", "He is on his way", "We guarantee it",
  ])("blocks: %s", (reply) => expect(breaksReplyRules(reply)).toBe(true));
  it.each(["What's your postcode?", "The team will confirm a time with you.", "Is water still coming through?"])("allows: %s", (reply) =>
    expect(breaksReplyRules(reply)).toBe(false));
});

describe("emergencies", () => {
  it("spots gas first, then other urgent words", () => {
    expect(detectEmergency("I can smell gas in the kitchen")).toBe("gas");
    expect(detectEmergency("A burst pipe!")).toBe("urgent");
    expect(detectEmergency("Can you fit a new tap?")).toBeNull();
  });
});

describe("opening hours (UK time, including summer time)", () => {
  it("uses London time", () => {
    expect(isOpen(DEFAULT_HOURS, new Date("2026-07-06T07:30:00Z"))).toBe(true); // 08:30 BST Monday
    expect(isOpen(DEFAULT_HOURS, new Date("2026-01-05T07:30:00Z"))).toBe(false); // 07:30 GMT Monday
    expect(isOpen(DEFAULT_HOURS, new Date("2026-07-04T12:00:00Z"))).toBe(false); // Saturday
    expect(londonToIso("2026-07-06T10:00")).toBe("2026-07-06T09:00:00.000Z");
  });
  it("never texts follow-ups late at night, even for 24 hour businesses", () => {
    const allDay = Object.fromEntries(Object.keys(DEFAULT_HOURS).map((d) => [d, { closed: false, open: "00:00", close: "23:59" }])) as typeof DEFAULT_HOURS;
    expect(canSendFollowUp(allDay, new Date("2026-01-05T23:00:00Z"))).toBe(false);
    expect(canSendFollowUp(allDay, new Date("2026-01-05T12:00:00Z"))).toBe(true);
  });
});

describe("plans", () => {
  const sub = (over: Partial<Subscription>) => ({ plan: "professional", status: "trialing", stripe_subscription_id: null, trial_ends_at: "2026-01-10T00:00:00Z", ...over }) as Subscription;
  const now = Date.parse("2026-01-05T00:00:00Z");
  it("a live trial is limited, an expired one can send nothing", () => {
    expect(entitlements(sub({}), now)).toMatchObject({ active: true, smsLimit: TRIAL_SMS_LIMIT, ai: true });
    expect(entitlements(sub({ trial_ends_at: "2026-01-01T00:00:00Z" }), now)).toMatchObject({ active: false, smsLimit: 0, ai: false });
    expect(entitlements(null, now).active).toBe(false);
  });
  it("paid plans give what they list, cancelled ones nothing", () => {
    expect(entitlements(sub({ plan: "starter", status: "active", stripe_subscription_id: "s" }), now)).toMatchObject({ ai: false, followUps: false, smsLimit: 200, members: 1 });
    expect(entitlements(sub({ status: "canceled", stripe_subscription_id: "s" }), now).active).toBe(false);
  });
});

describe("photo type check", () => {
  it("reads the file itself, not its name", () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0]))).toBe("image/jpeg");
    expect(sniffImage(new TextEncoder().encode("<script>"))).toBeNull();
  });
});
