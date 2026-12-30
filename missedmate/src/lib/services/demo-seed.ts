/** Fictional data for the demo. Phone numbers are from Ofcom's ranges reserved for drama and examples. */
import { MemoryDb } from "@/lib/data/memory";
import { DEFAULT_HOURS } from "@/lib/domain/time";
import { DEFAULT_MISSED_MESSAGE, DEFAULT_OOH_MESSAGE, fillTemplate, OPT_OUT_FOOTER } from "@/lib/domain/rules";
import type { LeadStatus, Urgency } from "@/lib/domain/types";

export const DEMO_BUSINESS_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000002";
const DAY = 86_400_000;

type Seed = [name: string | null, phone: string, postcode: string | null, job: string | null, service: string | null, status: LeadStatus, urgency: Urgency, value: number | null, daysAgo: number, reply: string | null];

const SEED: Seed[] = [
  ["Priya Shah", "+447700900101", "LS6 3HN", "Kitchen tap leaking under the sink", "Leak repair", "booked", "high", 14000, 1.2, "The kitchen tap is leaking under the sink, it's filling a bucket."],
  ["Tom Ellis", "+447700900102", "LS8 2PQ", "Boiler losing pressure every few days", "Boiler repair", "quoted", "normal", 32000, 3, "My boiler keeps losing pressure every couple of days."],
  [null, "+447700900103", null, null, null, "new", "unknown", null, 0.1, null],
  ["Grace Okafor", "+447700900104", "LS17 5AB", "Replace bathroom radiator with towel rail", "Radiator fitting", "qualified", "normal", 26000, 2, "Can you swap a bathroom radiator for a towel rail?"],
  ["Daniel Price", "+447700900105", "LS12 1XY", "Outside tap install", "Tap installation", "completed", "low", 9500, 12, "Looking to get an outside tap fitted."],
  ["Aisha Rahman", "+447700900106", "LS4 2JD", "Blocked downstairs toilet", "Blockage", "completed", "high", 11000, 9, "Downstairs loo is blocked and won't drain."],
  [null, "+447700900107", "LS15 8ZA", "Shower running cold", "Shower repair", "contacted", "normal", null, 5, "Shower's only running cold."],
  ["Owen Hughes", "+447700900108", "BD3 7LL", "Full bathroom refit", "Bathroom refit", "lost", "low", 450000, 20, "Wanting a price for a full bathroom refit."],
  ["Sofia Marino", "+447700900109", "LS7 4QR", "Dripping overflow pipe outside", "Leak repair", "new", "normal", null, 0.4, "There's water dripping from a pipe outside near the roof."],
  ["Ben Carter", "+447700900110", "LS11 6TT", "Annual boiler service", "Boiler service", "booked", "low", 8500, 6, "Could I book a boiler service?"],
];

export async function createDemoDb(now = new Date()) {
  const db = new MemoryDb();
  const bid = DEMO_BUSINESS_ID;
  const iso = (daysAgo: number, plusMinutes = 0) => new Date(now.getTime() - daysAgo * DAY + plusMinutes * 60_000).toISOString();
  const name = "Demo Plumbing & Heating";
  await db.insert("businesses", { id: bid, name, owner_name: "Sam Demo", email: "demo@example.com", phone: "+447700900000", category: "plumber", postcode: "LS1 4AP", twilio_number: "+447700900999", created_at: iso(30) });
  await db.insert("profiles", { id: DEMO_USER_ID, full_name: "Sam Demo", email: "demo@example.com" });
  await db.insert("business_members", { business_id: bid, user_id: DEMO_USER_ID, role: "owner" });
  await db.insert("business_settings", {
    business_id: bid, auto_reply_enabled: true, call_mode: "ring_first", ring_seconds: 20, call_screening: true,
    opening_hours: DEFAULT_HOURS, send_outside_hours: true, cooldown_minutes: 240,
    missed_call_message: DEFAULT_MISSED_MESSAGE, out_of_hours_message: DEFAULT_OOH_MESSAGE,
    emergency_available: true, emergency_instructions: "For an active leak, turn off your stopcock. Sam will call you as soon as possible.",
    response_style: "friendly", ai_enabled: true, ai_instructions: "", service_area: "Leeds (LS postcodes)", owner_alerts_sms: false,
    no_reply_follow_up: true, no_reply_hours: 24, owner_reminder: true, owner_reminder_hours: 4, quote_follow_up: true, quote_follow_up_days: 3,
  });
  await db.insert("subscriptions", { business_id: bid, plan: "professional", status: "active", trial_ends_at: null, current_period_end: null, cancel_at_period_end: false, stripe_customer_id: null, stripe_subscription_id: "demo" });

  let n = 0;
  for (const [customer_name, phone, postcode, job, service, status, urgency, value, daysAgo, reply] of SEED) {
    const lead = await db.insert("leads", {
      business_id: bid, customer_name, phone, postcode, job_description: job, service, status, urgency, source: "missed_call",
      estimated_value_pence: value, created_at: iso(daysAgo), last_contact_at: iso(daysAgo, 30), quoted_at: status === "quoted" ? iso(daysAgo - 0.5) : null,
      ai_summary: job ? `${customer_name ?? "Customer"} needs: ${job}${postcode ? ` (${postcode})` : ""}.` : null,
    });
    const convo = await db.insert("conversations", { business_id: bid, lead_id: lead.id, phone, created_at: iso(daysAgo), last_message_at: iso(daysAgo, 6), needs_attention: status === "new" });
    await db.insert("calls", { business_id: bid, twilio_call_sid: `demo-call-${++n}`, from_number: phone, status: "missed", dial_status: "no-answer", lead_id: lead.id, auto_reply: "sent", created_at: iso(daysAgo) });
    const msg = (direction: "inbound" | "outbound", author: "customer" | "ai" | "system", body: string, min: number) =>
      db.insert("messages", { business_id: bid, conversation_id: convo.id, direction, author, body, status: direction === "inbound" ? "received" : "delivered", kind: author === "system" ? "missed_call" : "reply", created_at: iso(daysAgo, min) });
    await msg("outbound", "system", `${fillTemplate(DEFAULT_MISSED_MESSAGE, { business: name, owner: "Sam" })}\n\n${OPT_OUT_FOOTER}`, 0.5);
    if (reply) {
      await msg("inbound", "customer", reply, 3);
      await msg("outbound", "ai", "Thanks for letting us know. What's your postcode, so we can check the service area?", 4);
      if (postcode) await msg("inbound", "customer", postcode, 6);
    }
    await db.insert("activity_logs", { business_id: bid, lead_id: lead.id, type: "call_missed", summary: `Missed call from ${customer_name ?? "a new number"}`, created_at: iso(daysAgo) });
    if (reply) await db.insert("activity_logs", { business_id: bid, lead_id: lead.id, type: "sms_received", summary: `Reply from ${customer_name ?? "customer"}`, created_at: iso(daysAgo, 3) });
    if (status === "booked") await db.insert("bookings", { business_id: bid, lead_id: lead.id, requested_at: iso(-2), status: "accepted" });
    if (status === "qualified") await db.insert("bookings", { business_id: bid, lead_id: lead.id, requested_at: iso(-3), status: "requested", notes: "Mornings are best" });
    if (status === "quoted") await db.insert("follow_ups", { business_id: bid, lead_id: lead.id, type: "quote", due_at: iso(-1) });
    if (status === "new" && reply) await db.insert("follow_ups", { business_id: bid, lead_id: lead.id, type: "owner_reminder", due_at: iso(-0.1) });
  }
  for (const d of [1, 2, 4, 4, 8, 11, 15]) {
    await db.insert("calls", { business_id: bid, twilio_call_sid: `demo-call-${++n}`, from_number: "+447700900101", status: "answered", dial_status: "completed", accepted: true, created_at: iso(d, 90) });
  }
  return db;
}
