import { DuplicateError, one } from "@/lib/data/db";
import { fillTemplate, isMissedCall } from "@/lib/domain/rules";
import type { Call } from "@/lib/domain/types";
import { formatPhone, isUkMobile, normalizePhone } from "@/lib/domain/uk";
import type { Account } from "./account";
import { logActivity } from "./activity";
import type { Deps } from "./deps";
import { ensureConversation, findOrCreateLead, openNow, scheduleFollowUp } from "./leads";
import { sendSms } from "./messaging";

export const AUTO_REPLY_LABELS: Record<string, string> = {
  sent: "Text sent", disabled: "Auto-reply off", opted_out: "Opted out", outside_hours: "Closed, not sent", cooldown: "Texted recently",
  withheld: "Number withheld", not_mobile: "Not a UK mobile", own_number: "Your own phone", subscription: "Plan inactive",
  limit: "Allowance used", no_provider: "SMS not connected", no_number: "No number", failed: "Send failed", duplicate: "Already sent",
};

export async function recordIncomingCall(deps: Deps, businessId: string, callSid: string, from: string | null): Promise<void> {
  try {
    await deps.db.insert("calls", { business_id: businessId, twilio_call_sid: callSid, from_number: normalizePhone(from), created_at: deps.now().toISOString() });
  } catch (e) {
    if (!(e instanceof DuplicateError)) throw e;
  }
}

/** Decide, once, whether a call was answered; recover it if it was missed. Safe to call repeatedly. */
export async function finishCall(
  deps: Deps,
  account: Account,
  callSid: string,
  result: { dialStatus: string | null; bridged?: string | null; duration?: number | null },
): Promise<Call | null> {
  const where = { business_id: account.business.id, twilio_call_sid: callSid };
  const call = await one(deps.db, "calls", where);
  if (!call || call.status !== "ringing") return call;
  const { settings } = account;
  const forwarded = settings.call_mode === "forwarded";
  const missed = forwarded || isMissedCall({ screening: settings.call_screening, accepted: call.accepted, dialStatus: result.dialStatus, bridged: result.bridged });
  // Only the request that moves it off "ringing" goes on to send anything.
  const [claimed] = await deps.db.update("calls", { ...where, status: "ringing" }, {
    status: missed ? "missed" : "answered", dial_status: forwarded ? "forwarded" : result.dialStatus, duration_seconds: result.duration ?? null,
  });
  if (!claimed) return one(deps.db, "calls", where);
  if (!missed) {
    await logActivity(deps.db, account.business.id, "call_answered", `Answered call from ${formatPhone(claimed.from_number)}`);
    return claimed;
  }
  const outcome = await recoverMissedCall(deps, account, claimed);
  const [updated] = await deps.db.update("calls", { id: claimed.id }, outcome);
  return updated;
}

async function recoverMissedCall(deps: Deps, account: Account, call: Call): Promise<{ auto_reply: string; lead_id?: string }> {
  const { db } = deps;
  const { business, settings } = account;
  const from = call.from_number;
  await logActivity(db, business.id, "call_missed", `Missed call from ${formatPhone(from)}`);
  if (!from) return { auto_reply: "withheld" };
  if (from === business.phone) return { auto_reply: "own_number" };

  const now = deps.now();
  const { lead } = await findOrCreateLead(db, business.id, from, "missed_call", now);
  const convo = await ensureConversation(db, lead);
  if (settings.owner_reminder && lead.status === "new") {
    await scheduleFollowUp(db, business.id, lead.id, "owner_reminder", new Date(now.getTime() + settings.owner_reminder_hours * 3_600_000));
  }
  const done = (auto_reply: string) => ({ auto_reply, lead_id: lead.id });
  const skip = async (reason: string) => {
    await db.update("conversations", { id: convo.id }, { needs_attention: true });
    return done(reason);
  };

  if (!isUkMobile(from)) return skip("not_mobile");
  if (!settings.auto_reply_enabled) return skip("disabled");
  const open = openNow(settings, now);
  if (!open && !settings.send_outside_hours) return skip("outside_hours");
  const contact = await one(db, "contacts", { business_id: business.id, phone: from });
  if (contact?.opted_out_at) return skip("opted_out");
  if (!(await db.claimAutoReply(business.id, from, settings.cooldown_minutes))) return done("cooldown");

  const template = open ? settings.missed_call_message : settings.out_of_hours_message;
  const sent = await sendSms(deps, account, convo, {
    body: fillTemplate(template, { business: business.name, owner: business.owner_name }),
    author: "system", kind: "missed_call", dedupeKey: `missed:${call.twilio_call_sid}`,
  });
  if (!sent.ok) {
    // Nothing went out (and no retry is queued), so do not let the cooldown block the next call.
    if (sent.reason !== "failed" && sent.reason !== "duplicate") await db.update("contacts", { business_id: business.id, phone: from }, { last_auto_reply_at: null });
    return skip(sent.reason);
  }
  await logActivity(db, business.id, "auto_reply", `Missed-call text sent to ${formatPhone(from)}`, lead.id);
  if (settings.no_reply_follow_up) {
    await scheduleFollowUp(db, business.id, lead.id, "no_reply", new Date(now.getTime() + settings.no_reply_hours * 3_600_000));
  }
  return done("sent");
}
