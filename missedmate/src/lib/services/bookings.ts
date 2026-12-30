import { one } from "@/lib/data/db";
import { formatSlot } from "@/lib/domain/time";
import type { Booking } from "@/lib/domain/types";
import type { Account } from "./account";
import { logActivity } from "./activity";
import type { Deps } from "./deps";
import { changeLeadStatus, ensureConversation } from "./leads";
import { createCustomerLink } from "./links";
import { sendSms } from "./messaging";

const OPEN = ["requested", "time_suggested", "customer_agreed"] as const;

/** Record a request. A request is never a confirmed appointment; only the business can accept it. */
export async function requestBooking(deps: Deps, businessId: string, leadId: string, requestedAt: Date, notes: string | null) {
  if (Number.isNaN(requestedAt.getTime()) || requestedAt <= deps.now() || requestedAt.getTime() > deps.now().getTime() + 366 * 86_400_000) return null;
  const [open] = await deps.db.select("bookings", { where: { business_id: businessId, lead_id: leadId, status: [...OPEN] }, limit: 1 });
  const patch = { requested_at: requestedAt.toISOString(), suggested_at: null, status: "requested" as const, notes };
  const booking = open
    ? (await deps.db.update("bookings", { id: open.id }, patch))[0]
    : await deps.db.insert("bookings", { business_id: businessId, lead_id: leadId, ...patch });
  await logActivity(deps.db, businessId, "booking_requested", `Booking requested for ${formatSlot(patch.requested_at)}`, leadId);
  return booking;
}

export type BookingAction = { type: "accept" } | { type: "decline" } | { type: "suggest"; at: string };

/** Apply the owner's decision and tell the customer. The decision stands even if the text cannot be sent. */
export async function decideBooking(deps: Deps, account: Account, bookingId: string, action: BookingAction) {
  const { db } = deps;
  const business_id = account.business.id;
  const booking = await one(db, "bookings", { id: bookingId, business_id });
  if (!booking || !(OPEN as readonly string[]).includes(booking.status)) return { ok: false as const, error: "This request has already been dealt with." };
  const lead = await one(db, "leads", { id: booking.lead_id, business_id });
  if (!lead) return { ok: false as const, error: "Lead not found." };

  const time = booking.status === "customer_agreed" && booking.suggested_at ? booking.suggested_at : booking.requested_at;
  let patch: Partial<Booking>;
  let text: string;
  if (action.type === "accept") {
    patch = { status: "accepted", requested_at: time, suggested_at: null };
    text = `${account.business.name}: your booking for ${formatSlot(time)} has been accepted by our team.`;
  } else if (action.type === "decline") {
    patch = { status: "declined" };
    text = `${account.business.name}: sorry, we can't do ${formatSlot(time)}. Reply here if you'd like to arrange something else.`;
  } else {
    if (new Date(action.at) <= deps.now()) return { ok: false as const, error: "Suggest a time in the future." };
    patch = { status: "time_suggested", suggested_at: action.at };
    const link = await createCustomerLink(db, deps.appUrl, business_id, lead.id, deps.now());
    text = `${account.business.name}: we can't do ${formatSlot(time)}. Would ${formatSlot(action.at)} work? Choose here: ${link}`;
  }
  const [claimed] = await db.update("bookings", { id: booking.id, status: booking.status }, patch);
  if (!claimed) return { ok: false as const, error: "This request changed while you were looking at it. Refresh the page." };
  if (action.type === "accept") await changeLeadStatus(db, account.settings, lead, "booked", deps.now());
  await logActivity(db, business_id, `booking_${claimed.status}`, `Booking ${claimed.status.replace("_", " ")}`, lead.id);
  const sent = await sendSms(deps, account, await ensureConversation(db, lead), { body: text, author: "system", kind: "booking" });
  return { ok: true as const, notified: sent.ok, warning: sent.ok ? null : sent.detail };
}
