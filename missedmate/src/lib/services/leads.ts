import { DuplicateError, one, type Db } from "@/lib/data/db";
import { isOpen } from "@/lib/domain/time";
import type { Conversation, FollowUpType, Lead, LeadSource, LeadStatus, Settings } from "@/lib/domain/types";
import { formatPhone } from "@/lib/domain/uk";
import { logActivity } from "./activity";

const CLOSED: LeadStatus[] = ["completed", "lost"];

/** The open lead for this number, or a new one. */
export async function findOrCreateLead(db: Db, businessId: string, phone: string, source: LeadSource, now: Date): Promise<{ lead: Lead; created: boolean }> {
  const existing = await db.select("leads", { where: { business_id: businessId, phone }, order: { by: "created_at" } });
  const open = existing.find((l) => !CLOSED.includes(l.status));
  if (open) return { lead: open, created: false };
  const lead = await db.insert("leads", { business_id: businessId, phone, source, created_at: now.toISOString(), customer_name: existing[0]?.customer_name ?? null });
  await logActivity(db, businessId, "lead_created", `New lead from ${formatPhone(phone)}`, lead.id);
  return { lead, created: true };
}

/** One conversation per number; it always points at the current lead. */
export async function ensureConversation(db: Db, lead: Lead): Promise<Conversation> {
  const where = { business_id: lead.business_id, phone: lead.phone };
  let convo = await one(db, "conversations", where);
  if (!convo) {
    try {
      return await db.insert("conversations", { ...where, lead_id: lead.id });
    } catch (e) {
      if (!(e instanceof DuplicateError)) throw e;
      convo = (await one(db, "conversations", where))!;
    }
  }
  if (convo.lead_id !== lead.id) {
    [convo] = await db.update("conversations", { id: convo.id }, { lead_id: lead.id, mode: "ai", ai_turns: 0 });
  }
  return convo;
}

export async function scheduleFollowUp(db: Db, businessId: string, leadId: string, type: FollowUpType, dueAt: Date) {
  try {
    await db.insert("follow_ups", { business_id: businessId, lead_id: leadId, type, due_at: dueAt.toISOString() });
  } catch (e) {
    if (!(e instanceof DuplicateError)) throw e; // Each lead gets each follow-up type at most once.
  }
}

export async function cancelFollowUps(db: Db, businessId: string, leadId: string, types: FollowUpType[], note: string) {
  await db.update("follow_ups", { business_id: businessId, lead_id: leadId, type: types, status: "pending" }, { status: "cancelled", note });
}

/** Keep follow-ups and timestamps consistent whenever a lead moves through the pipeline. */
export async function changeLeadStatus(db: Db, settings: Settings, lead: Lead, status: LeadStatus, now: Date) {
  if (status === lead.status) return;
  await db.update("leads", { id: lead.id, business_id: lead.business_id }, { status, ...(status === "quoted" ? { quoted_at: now.toISOString() } : {}) });
  const bid = lead.business_id;
  if (status !== "new") await cancelFollowUps(db, bid, lead.id, ["owner_reminder"], `Lead marked ${status}`);
  if (!["new", "contacted"].includes(status)) await cancelFollowUps(db, bid, lead.id, ["no_reply"], `Lead marked ${status}`);
  if (status === "quoted" && settings.quote_follow_up) {
    await scheduleFollowUp(db, bid, lead.id, "quote", new Date(now.getTime() + settings.quote_follow_up_days * 86_400_000));
  } else if (status !== "quoted") {
    await cancelFollowUps(db, bid, lead.id, ["quote"], `Lead marked ${status}`);
  }
}

export const openNow = (settings: Settings, now: Date) => isOpen(settings.opening_hours, now);
