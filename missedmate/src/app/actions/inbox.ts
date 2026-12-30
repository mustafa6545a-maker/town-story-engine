"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { one } from "@/lib/data/db";
import { londonToIso } from "@/lib/domain/time";
import { parseForm, type ActionState } from "@/lib/form";
import { replySchema } from "@/lib/schemas";
import { requireContext } from "@/lib/server/context";
import { logActivity } from "@/lib/services/activity";
import { decideBooking, type BookingAction } from "@/lib/services/bookings";
import { cancelFollowUps, changeLeadStatus, ensureConversation } from "@/lib/services/leads";
import { sendSms } from "@/lib/services/messaging";

export async function sendReply(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(replySchema, form);
  if ("state" in parsed) return parsed.state;
  const ctx = await requireContext();
  const convo = await one(ctx.db, "conversations", { id: parsed.data.conversation_id, business_id: ctx.business.id });
  if (!convo) return { ok: false, message: "Conversation not found." };
  const deps = ctx.system();
  if (!(await deps.db.rateLimit(`reply:${ctx.business.id}`, 60, 20))) return { ok: false, message: "You're sending very quickly. Wait a moment." };
  // Writing to the customer yourself takes over from the assistant.
  await deps.db.update("conversations", { id: convo.id }, { mode: "human", needs_attention: false });
  const sent = await sendSms(deps, ctx, convo, { body: parsed.data.body, author: "owner", kind: "reply" });
  revalidatePath("/app", "layout");
  if (!sent.ok) return { ok: false, message: sent.detail, values: { body: parsed.data.body } };
  await cancelFollowUps(deps.db, ctx.business.id, convo.lead_id, ["owner_reminder"], "You replied");
  const lead = await one(deps.db, "leads", { id: convo.lead_id });
  if (lead?.status === "new") await changeLeadStatus(deps.db, ctx.settings, lead, "contacted", deps.now());
  return { ok: true, message: "Sent." };
}

export async function setConversationMode(conversationId: string, mode: "ai" | "human"): Promise<ActionState> {
  if (!z.uuid().safeParse(conversationId).success || !["ai", "human"].includes(mode)) return { ok: false, message: "Invalid request." };
  const ctx = await requireContext();
  const convo = await one(ctx.db, "conversations", { id: conversationId, business_id: ctx.business.id });
  if (!convo) return { ok: false, message: "Conversation not found." };
  const { db } = ctx.system();
  await db.update("conversations", { id: convo.id }, { mode, ai_turns: 0 });
  await logActivity(db, ctx.business.id, "mode_changed", mode === "human" ? "You took over a conversation" : "Handed a conversation back to the assistant", convo.lead_id);
  revalidatePath("/app", "layout");
  return { ok: true, message: mode === "human" ? "You're in control. The assistant won't reply." : "The assistant will answer the next message." };
}

export async function markHandled(conversationId: string): Promise<ActionState> {
  if (!z.uuid().safeParse(conversationId).success) return { ok: false, message: "Invalid request." };
  const ctx = await requireContext();
  const convo = await one(ctx.db, "conversations", { id: conversationId, business_id: ctx.business.id });
  if (!convo) return { ok: false, message: "Conversation not found." };
  await ctx.system().db.update("conversations", { id: convo.id }, { needs_attention: false });
  revalidatePath("/app", "layout");
  return { ok: true, message: "Marked as handled." };
}

export async function openConversation(leadId: string): Promise<{ id: string } | null> {
  if (!z.uuid().safeParse(leadId).success) return null;
  const ctx = await requireContext();
  const lead = await one(ctx.db, "leads", { id: leadId, business_id: ctx.business.id });
  if (!lead) return null;
  return { id: (await ensureConversation(ctx.system().db, lead)).id };
}

export async function decide(_: ActionState, form: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(form.get("booking_id"));
  const type = z.enum(["accept", "decline", "suggest"]).safeParse(form.get("action"));
  if (!id.success || !type.success) return { ok: false, message: "Invalid request." };
  let action: BookingAction;
  if (type.data === "suggest") {
    const at = londonToIso(String(form.get("suggested_at") ?? ""));
    if (!at) return { ok: false, message: "Choose a date and time to suggest." };
    action = { type: "suggest", at };
  } else action = { type: type.data };
  const ctx = await requireContext();
  if (!(await one(ctx.db, "bookings", { id: id.data, business_id: ctx.business.id }))) return { ok: false, message: "Booking not found." };
  const result = await decideBooking(ctx.system(), ctx, id.data, action);
  revalidatePath("/app", "layout");
  if (!result.ok) return { ok: false, message: result.error };
  return { ok: true, message: result.notified ? "Done. The customer has been texted." : `Saved, but the customer was not texted. ${result.warning}` };
}
