import { DuplicateError, one } from "@/lib/data/db";
import { entitlements } from "@/lib/domain/plans";
import { OPT_OUT_FOOTER } from "@/lib/domain/rules";
import type { Conversation, Message } from "@/lib/domain/types";
import type { Account } from "./account";
import { logActivity } from "./activity";
import type { Deps } from "./deps";

export type SendOutcome =
  | { ok: true; message: Message }
  | { ok: false; reason: "no_provider" | "no_number" | "opted_out" | "subscription" | "limit" | "duplicate" | "failed"; detail: string };

export const SEND_REASONS: Record<string, string> = {
  no_provider: "Text messaging is not connected yet. Add your Twilio keys to send messages.",
  no_number: "Your business does not have a MissedMate number yet. Set one up under Settings.",
  opted_out: "This customer has replied STOP, so no messages can be sent to them.",
  subscription: "Your trial or subscription is not active. Choose a plan under Billing.",
  limit: "You have used this month's text allowance. Upgrade your plan under Billing.",
  duplicate: "That message has already been sent.",
  failed: "The message could not be sent. Check the number and try again.",
};
const no = (reason: Exclude<SendOutcome, { ok: true }>["reason"], detail?: string): SendOutcome => ({ ok: false, reason, detail: detail ?? SEND_REASONS[reason] });

export function monthStart(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}
export function smsUsage(deps: Deps, businessId: string) {
  return deps.db.count("messages", { where: { business_id: businessId, direction: "outbound", status: ["queued", "sent", "delivered"], created_at: { gte: monthStart(deps.now()) } } });
}

const MAX_ATTEMPTS = 3;
const backoff = (attempt: number) => 2 ** attempt * 60_000;

/** The single gate every outgoing text goes through: opt-out, plan, allowance and de-duplication. */
export async function sendSms(
  deps: Deps,
  account: Account,
  conversation: Conversation,
  msg: { body: string; author: Message["author"]; kind: Message["kind"]; dedupeKey?: string },
): Promise<SendOutcome> {
  const { db } = deps;
  const business_id = account.business.id;
  const contact = await one(db, "contacts", { business_id, phone: conversation.phone });
  if (contact?.opted_out_at) return no("opted_out");
  if (!deps.sms) return no("no_provider");
  if (!account.business.twilio_number) return no("no_number");
  const ent = entitlements(account.subscription, deps.now().getTime());
  if (!ent.active) return no("subscription");
  if ((await smsUsage(deps, business_id)) >= ent.smsLimit) return no("limit");

  const firstOutbound = (await db.count("messages", { where: { conversation_id: conversation.id, direction: "outbound", status: ["sent", "delivered", "queued"] } })) === 0;
  const body = firstOutbound ? `${msg.body}\n\n${OPT_OUT_FOOTER}` : msg.body;

  let row: Message;
  try {
    row = await db.insert("messages", {
      business_id, conversation_id: conversation.id, direction: "outbound", author: msg.author, kind: msg.kind,
      body, status: "queued", dedupe_key: msg.dedupeKey ?? null, created_at: deps.now().toISOString(),
    });
  } catch (e) {
    if (e instanceof DuplicateError) return no("duplicate");
    throw e;
  }
  return deliver(deps, account, conversation, row);
}

async function deliver(deps: Deps, account: Account, conversation: Conversation, row: Message): Promise<SendOutcome> {
  const { db } = deps;
  const attempts = row.attempts + 1;
  const result = await deps.sms!.send({ from: account.business.twilio_number!, to: conversation.phone, body: row.body });
  const stamp = deps.now().toISOString();
  if (!result.ok) {
    const retry = result.retryable && attempts < MAX_ATTEMPTS;
    await db.update("messages", { id: row.id }, { status: "failed", error: result.error.slice(0, 300), attempts, next_retry_at: retry ? new Date(deps.now().getTime() + backoff(attempts)).toISOString() : null });
    if (!retry) {
      await db.update("conversations", { id: conversation.id }, { needs_attention: true });
      await logActivity(db, account.business.id, "sms_failed", "A text message failed to send", conversation.lead_id);
    }
    return no("failed");
  }
  const [sent] = await db.update("messages", { id: row.id }, { status: "sent", twilio_sid: result.sid, attempts, next_retry_at: null, error: null });
  await db.update("conversations", { id: conversation.id }, { last_message_at: stamp });
  await db.update("leads", { id: conversation.lead_id }, { last_contact_at: stamp });
  return { ok: true, message: sent };
}

/** Retry messages the provider definitely rejected for a temporary reason (rate limit or provider error). */
export async function retryFailedMessages(deps: Deps) {
  if (!deps.sms) return 0;
  const due = await deps.db.select("messages", { where: { status: "failed", next_retry_at: { lte: deps.now().toISOString() } }, limit: 50 });
  let retried = 0;
  for (const m of due) {
    // Claim it first so two overlapping runs cannot both send.
    const [claimed] = await deps.db.update("messages", { id: m.id, status: "failed", attempts: m.attempts }, { status: "queued", next_retry_at: null });
    if (!claimed) continue;
    const convo = await one(deps.db, "conversations", { id: m.conversation_id });
    const business = await one(deps.db, "businesses", { id: m.business_id });
    const settings = await one(deps.db, "business_settings", { business_id: m.business_id });
    const subscription = await one(deps.db, "subscriptions", { business_id: m.business_id });
    if (!convo || !business?.twilio_number || !settings) continue;
    const contact = await one(deps.db, "contacts", { business_id: m.business_id, phone: convo.phone });
    if (contact?.opted_out_at || !entitlements(subscription, deps.now().getTime()).active) {
      await deps.db.update("messages", { id: m.id }, { status: "failed", error: "Not retried: opted out or plan inactive" });
      continue;
    }
    await deliver(deps, { business, settings, subscription }, convo, claimed);
    retried++;
  }
  return retried;
}
