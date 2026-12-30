"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { one } from "@/lib/data/db";
import { londonToIso } from "@/lib/domain/time";
import type { ActionState } from "@/lib/form";
import { liveDeps } from "@/lib/server/context";
import { has } from "@/lib/server/env";
import { allow, clientIp } from "@/lib/server/limit";
import { logActivity } from "@/lib/services/activity";
import { requestBooking } from "@/lib/services/bookings";
import { resolveCustomerLink } from "@/lib/services/links";

async function open(token: string) {
  if (!has.server() || !(await allow(`link:${await clientIp()}`, 600, 30))) return null;
  const deps = liveDeps();
  const link = await resolveCustomerLink(deps.db, token);
  return link ? { deps, link } : null;
}
const EXPIRED: ActionState = { ok: false, message: "This link has expired. Text us and we'll send a new one." };

export async function customerRequestBooking(_: ActionState, form: FormData): Promise<ActionState> {
  const at = londonToIso(String(form.get("requested_at") ?? ""));
  const notes = z.string().trim().max(500).safeParse(form.get("notes") ?? "");
  if (!at || !notes.success) return { ok: false, message: "Choose a date and time." };
  const found = await open(String(form.get("token")));
  if (!found) return EXPIRED;
  const booking = await requestBooking(found.deps, found.link.business_id, found.link.lead_id, new Date(at), notes.data || null);
  if (!booking) return { ok: false, message: "Choose a time in the next 12 months that hasn't passed." };
  revalidatePath("/r/[token]", "page");
  return { ok: true, message: "Request sent. It is not booked until the business accepts it." };
}

export async function customerAcceptSuggestion(_: ActionState, form: FormData): Promise<ActionState> {
  const found = await open(String(form.get("token")));
  if (!found) return EXPIRED;
  const { deps, link } = found;
  const booking = await one(deps.db, "bookings", { business_id: link.business_id, lead_id: link.lead_id, status: "time_suggested" });
  // Check the time shown is still the one on offer before agreeing to it.
  if (!booking?.suggested_at || booking.suggested_at !== form.get("suggested_at")) return { ok: false, message: "That time is no longer on offer. Refresh the page." };
  await deps.db.update("bookings", { id: booking.id, status: "time_suggested" }, { status: "customer_agreed" });
  await logActivity(deps.db, link.business_id, "booking_customer_agreed", "Customer agreed to the suggested time. Confirm it to book.", link.lead_id);
  revalidatePath("/r/[token]", "page");
  return { ok: true, message: "Thanks. The business will confirm it with you." };
}
