import { one } from "@/lib/data/db";
import { CATEGORIES } from "@/lib/domain/categories";
import { entitlements } from "@/lib/domain/plans";
import { breaksReplyRules, SAFE_FALLBACK } from "@/lib/domain/rules";
import type { Lead } from "@/lib/domain/types";
import { normalizePostcode } from "@/lib/domain/uk";
import type { Account } from "./account";
import { logActivity } from "./activity";
import { requestBooking } from "./bookings";
import type { Deps, ReceptionistOutput } from "./deps";
import { alertOwner } from "./inbound";
import { createCustomerLink } from "./links";
import { sendSms } from "./messaging";

const HOURLY_LIMIT = 15;

/** Ask the assistant for the next reply to `messageId`, then check everything it said before acting on it. */
export async function runReceptionist(deps: Deps, account: Account, conversationId: string, messageId: string) {
  const { db } = deps;
  const { business, settings, subscription } = account;
  const convo = await one(db, "conversations", { id: conversationId, business_id: business.id });
  if (!convo || convo.mode !== "ai" || !deps.ai) return { replied: false as const, reason: "not_in_ai_mode" };
  const lead = (await one(db, "leads", { id: convo.lead_id, business_id: business.id }))!;

  const handOver = async (reason: string) => {
    await db.update("conversations", { id: convo.id }, { needs_attention: true });
    return { replied: false as const, reason };
  };
  if (!(await db.rateLimit(`ai:${business.id}:${convo.phone}`, 3600, HOURLY_LIMIT))) return handOver("rate_limited");

  const history = await db.select("messages", { where: { conversation_id: convo.id }, order: { by: "created_at" }, limit: 30 });
  const cat = CATEGORIES[business.category] ?? CATEGORIES.other;
  let out: ReceptionistOutput;
  try {
    out = await deps.ai.respond({
      business: { name: business.name, category: cat.label, questions: cat.questions },
      style: settings.response_style, instructions: settings.ai_instructions, serviceArea: settings.service_area,
      emergencyAvailable: settings.emergency_available, emergencyInstructions: settings.emergency_instructions,
      known: { customer_name: lead.customer_name, postcode: lead.postcode, service: lead.service, job_description: lead.job_description, urgency: lead.urgency },
      history: history.reverse().filter((m) => m.status !== "failed").map((m) => ({ from: m.direction === "inbound" ? "customer" : "business", text: m.body })),
      photosAllowed: true, now: deps.now(),
    });
  } catch (e) {
    console.error("receptionist failed", e instanceof Error ? e.message : e);
    await logActivity(db, business.id, "ai_error", "The AI receptionist could not reply. Please answer this one yourself.", lead.id);
    return handOver("ai_error");
  }

  // The owner may have taken over, or the customer sent more, while the assistant was thinking.
  const fresh = await one(db, "conversations", { id: convo.id });
  if (fresh?.mode !== "ai") return { replied: false as const, reason: "taken_over" };
  const [latest] = await db.select("messages", { where: { conversation_id: convo.id, direction: "inbound" }, order: { by: "created_at" }, limit: 1 });
  if (latest?.id !== messageId) return { replied: false as const, reason: "superseded" };

  const patch: Partial<Lead> = {};
  const text = (v: string | null, max: number) => (v?.trim() ? v.trim().slice(0, max) : null);
  if (text(out.customer_name, 100)) patch.customer_name = text(out.customer_name, 100);
  if (normalizePostcode(out.postcode)) patch.postcode = normalizePostcode(out.postcode);
  if (out.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) patch.email = out.email.slice(0, 200);
  if (text(out.service, 120)) patch.service = text(out.service, 120);
  if (text(out.job_description, 2000)) patch.job_description = text(out.job_description, 2000);
  if (out.urgency !== "unknown" && lead.urgency !== "emergency") patch.urgency = out.urgency;
  if (text(out.summary, 600)) patch.ai_summary = text(out.summary, 600);
  if (lead.status === "new" && patch.job_description && (patch.postcode ?? lead.postcode)) patch.status = "qualified";
  if (Object.keys(patch).length) await db.update("leads", { id: lead.id }, patch);

  const blocked = breaksReplyRules(out.reply) || !out.reply.trim();
  let reply = blocked ? SAFE_FALLBACK : out.reply.trim().slice(0, 600);

  if (out.preferred_time) {
    const booking = await requestBooking(deps, business.id, lead.id, new Date(out.preferred_time), "Asked for by text");
    if (booking) reply += " I've sent your preferred time as a request. It isn't booked until the team accepts it.";
  }
  if (!blocked && out.ask_for_photos && entitlements(subscription, deps.now().getTime()).active) {
    reply += ` You can add photos here: ${await createCustomerLink(db, deps.appUrl, business.id, lead.id, deps.now())}`;
  }

  const sent = await sendSms(deps, account, fresh, { body: reply, author: "ai", kind: "reply", dedupeKey: `ai:${messageId}` });
  if (!sent.ok) return handOver(sent.reason);
  await db.update("conversations", { id: convo.id }, { ai_turns: fresh.ai_turns + 1, needs_attention: blocked || out.needs_human });
  if (blocked || out.needs_human) await alertOwner(deps, account, "A customer needs a reply from you.", `human:${convo.id}`);
  return { replied: true as const, blocked };
}
