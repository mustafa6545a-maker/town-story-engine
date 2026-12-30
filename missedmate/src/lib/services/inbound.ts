import { DuplicateError, one } from "@/lib/data/db";
import { entitlements } from "@/lib/domain/plans";
import { detectEmergency, emergencyReply, optCommand } from "@/lib/domain/rules";
import type { Conversation, Lead, Message } from "@/lib/domain/types";
import { formatPhone, isUkMobile, normalizePhone } from "@/lib/domain/uk";
import type { Account } from "./account";
import { logActivity } from "./activity";
import type { Deps } from "./deps";
import { cancelFollowUps, ensureConversation, findOrCreateLead } from "./leads";
import { sendSms } from "./messaging";

export type Inbound = { from: string; body: string; sid: string };
export type InboundResult =
  | { status: "ignored" | "duplicate" | "opted_out" | "opted_in" }
  | { status: "stored"; lead: Lead; conversation: Conversation; message: Message; wantsAi: boolean };

/** Store a customer's text and apply the rules that never depend on AI: STOP, START and emergencies. */
export async function receiveSms(deps: Deps, account: Account, input: Inbound): Promise<InboundResult> {
  const { db } = deps;
  const { business, settings } = account;
  const phone = normalizePhone(input.from);
  if (!phone) return { status: "ignored" };
  if (await one(db, "messages", { twilio_sid: input.sid })) return { status: "duplicate" };

  const now = deps.now();
  const command = optCommand(input.body);
  const { lead } = await findOrCreateLead(db, business.id, phone, "sms", now);
  const convo = await ensureConversation(db, lead);
  let message: Message;
  try {
    message = await db.insert("messages", {
      business_id: business.id, conversation_id: convo.id, direction: "inbound", author: "customer",
      kind: command === "stop" ? "opt_out" : "reply", body: input.body.slice(0, 1600), status: "received", twilio_sid: input.sid, created_at: now.toISOString(),
    });
  } catch (e) {
    if (e instanceof DuplicateError) return { status: "duplicate" };
    throw e;
  }
  await db.update("conversations", { id: convo.id }, { last_message_at: now.toISOString() });
  await db.update("leads", { id: lead.id }, { last_contact_at: now.toISOString() });
  await cancelFollowUps(db, business.id, lead.id, ["no_reply"], "Customer replied");

  if (command) {
    const opted_out_at = command === "stop" ? now.toISOString() : null;
    const [existing] = await db.update("contacts", { business_id: business.id, phone }, { opted_out_at });
    if (!existing) await db.insert("contacts", { business_id: business.id, phone, opted_out_at });
    if (command === "stop") {
      await cancelFollowUps(db, business.id, lead.id, ["no_reply", "quote"], "Customer opted out");
      await db.update("messages", { conversation_id: convo.id, status: "failed" }, { next_retry_at: null });
    }
    await logActivity(db, business.id, command === "stop" ? "opt_out" : "opt_in", `${formatPhone(phone)} ${command === "stop" ? "opted out of texts" : "opted back in"}`, lead.id);
    return { status: command === "stop" ? "opted_out" : "opted_in" };
  }

  await logActivity(db, business.id, "sms_received", `Reply from ${lead.customer_name ?? formatPhone(phone)}`, lead.id);

  const emergency = detectEmergency(input.body);
  if (emergency) {
    await db.update("leads", { id: lead.id }, { urgency: "emergency" });
    await db.update("conversations", { id: convo.id }, { needs_attention: true });
    await logActivity(db, business.id, "emergency", `Possible emergency from ${formatPhone(phone)}`, lead.id);
    const ent = entitlements(account.subscription, now.getTime());
    if (settings.auto_reply_enabled && ent.active && isUkMobile(phone)) {
      const sent = await sendSms(deps, account, convo, {
        body: emergencyReply(emergency, business.name, settings.emergency_instructions),
        author: "system", kind: "reply", dedupeKey: `emergency:${lead.id}`,
      });
      await alertOwner(deps, account, `Possible emergency from ${formatPhone(phone)}: "${input.body.slice(0, 100)}"`, `alert:${lead.id}`);
      // The safety message stands alone on the first hit; later messages may continue with the assistant.
      if (sent.ok) return { status: "stored", lead, conversation: convo, message, wantsAi: false };
    }
  }

  const ent = entitlements(account.subscription, now.getTime());
  const wantsAi = convo.mode === "ai" && settings.ai_enabled && ent.ai && !!deps.ai && isUkMobile(phone) && convo.ai_turns < 12;
  if (!wantsAi) await db.update("conversations", { id: convo.id }, { needs_attention: true });
  return { status: "stored", lead, conversation: convo, message, wantsAi };
}

/** Text the business owner, if they asked for alerts. Counts towards the allowance like any text. */
export async function alertOwner(deps: Deps, account: Account, text: string, key: string) {
  const { business, settings, subscription } = account;
  if (!settings.owner_alerts_sms || !deps.sms || !business.twilio_number || !isUkMobile(business.phone)) return;
  if (!entitlements(subscription, deps.now().getTime()).active) return;
  if (!(await deps.db.rateLimit(`${business.id}:${key}`, 3600, 1))) return;
  await deps.sms.send({ from: business.twilio_number, to: business.phone, body: `MissedMate: ${text}` });
}
