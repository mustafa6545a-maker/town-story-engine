import { one } from "@/lib/data/db";
import { entitlements } from "@/lib/domain/plans";
import { canSendFollowUp } from "@/lib/domain/time";
import type { FollowUp } from "@/lib/domain/types";
import { formatPhone, isUkMobile } from "@/lib/domain/uk";
import { loadAccount } from "./account";
import { logActivity } from "./activity";
import type { Deps } from "./deps";
import { alertOwner } from "./inbound";
import { ensureConversation } from "./leads";
import { sendSms } from "./messaging";

const HOUR = 3_600_000;

/** Run every follow-up that is due. Each is claimed before anything is sent. */
export async function processFollowUps(deps: Deps, businessId?: string) {
  const due = await deps.db.select("follow_ups", {
    where: { status: "pending", due_at: { lte: deps.now().toISOString() }, ...(businessId ? { business_id: businessId } : {}) },
    order: { by: "due_at", asc: true }, limit: 100,
  });
  let done = 0;
  for (const f of due) {
    const [claimed] = await deps.db.update("follow_ups", { id: f.id, status: "pending" }, { status: "done", processed_at: deps.now().toISOString() });
    if (!claimed) continue;
    try {
      await run(deps, claimed);
      done++;
    } catch (e) {
      console.error("follow-up failed", f.id, e instanceof Error ? e.message : e);
      await deps.db.update("follow_ups", { id: f.id }, { status: "failed", note: "Unexpected error" });
    }
  }
  return done;
}

async function run(deps: Deps, f: FollowUp) {
  const { db } = deps;
  const finish = (status: FollowUp["status"], note: string | null = null) => db.update("follow_ups", { id: f.id }, { status, note });
  const account = await loadAccount(db, f.business_id);
  const lead = await one(db, "leads", { id: f.lead_id, business_id: f.business_id });
  if (!account || !lead) return finish("skipped", "Lead no longer exists");
  const { business, settings, subscription } = account;
  const who = lead.customer_name ?? formatPhone(lead.phone);

  if (f.type === "owner_reminder") {
    if (!settings.owner_reminder || lead.status !== "new") return finish("skipped", "Already handled");
    await db.update("conversations", { business_id: business.id, lead_id: lead.id }, { needs_attention: true });
    await logActivity(db, business.id, "owner_reminder", `Reminder: ${who} hasn't been contacted yet`, lead.id);
    await alertOwner(deps, account, `${who} is still waiting to hear from you.`, `reminder:${lead.id}`);
    return finish("done");
  }

  const ent = entitlements(subscription, deps.now().getTime());
  if (!ent.followUps) return finish("skipped", "Not included in the current plan");
  const enabled = f.type === "no_reply" ? settings.no_reply_follow_up && ["new", "contacted"].includes(lead.status) : settings.quote_follow_up && lead.status === "quoted";
  if (!enabled) return finish("skipped", "No longer needed");
  if (!isUkMobile(lead.phone)) return finish("skipped", "Not a UK mobile");
  const convo = await ensureConversation(db, lead);
  if (convo.mode === "human" && f.type === "no_reply") return finish("skipped", "You took over this conversation");
  const since = f.type === "quote" ? (lead.quoted_at ?? f.created_at) : f.created_at;
  if (await db.count("messages", { where: { conversation_id: convo.id, direction: "inbound", created_at: { gte: since } } })) return finish("skipped", "Customer has replied");
  if (!canSendFollowUp(settings.opening_hours, deps.now())) {
    // Wait for opening hours rather than texting someone at night.
    return db.update("follow_ups", { id: f.id }, { status: "pending", processed_at: null, due_at: new Date(deps.now().getTime() + HOUR).toISOString() });
  }
  const body = f.type === "no_reply"
    ? `Hi, it's ${business.name}. Do you still need help? Just reply with a few details about the job.`
    : `Hi, it's ${business.name}. Just checking you received our quote. Reply here if you have any questions.`;
  const sent = await sendSms(deps, account, convo, { body, author: "system", kind: "follow_up", dedupeKey: `followup:${f.id}` });
  if (!sent.ok) return finish(sent.reason === "opted_out" ? "cancelled" : "failed", sent.detail);
  await logActivity(db, business.id, "follow_up_sent", `Follow-up sent to ${who}`, lead.id);
  return finish("sent");
}
