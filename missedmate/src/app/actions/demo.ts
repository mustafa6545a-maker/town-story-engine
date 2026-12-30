"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { one } from "@/lib/data/db";
import { normalizePhone } from "@/lib/domain/uk";
import { parseForm, type ActionState } from "@/lib/form";
import { requireContext } from "@/lib/server/context";
import { finishCall, recordIncomingCall, AUTO_REPLY_LABELS } from "@/lib/services/calls";
import { receiveSms } from "@/lib/services/inbound";
import { runReceptionist } from "@/lib/services/receptionist";

/** Runs the real missed-call and reply pipeline against the visitor's private demo data. No text is sent. */
export async function simulateMissedCall(_: ActionState): Promise<ActionState> {
  const ctx = await requireContext();
  if (!ctx.demo) return { ok: false, message: "Only available in the demo." };
  const deps = ctx.system();
  const n = await deps.db.count("calls", { where: { business_id: ctx.business.id } });
  const from = `+447700900${String(200 + (n % 700)).padStart(3, "0")}`;
  const sid = `demo-sim-${crypto.randomUUID()}`;
  await recordIncomingCall(deps, ctx.business.id, sid, from);
  const call = await finishCall(deps, ctx, sid, { dialStatus: "no-answer" });
  revalidatePath("/app", "layout");
  return { ok: true, message: `Simulated a missed call. Result: ${AUTO_REPLY_LABELS[call?.auto_reply ?? ""] ?? call?.auto_reply}. Open Conversations to reply as the customer.` };
}

export async function simulateCustomerReply(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(z.object({ conversation_id: z.uuid(), body: z.string().trim().min(1, "Type a message").max(480, "Too long") }), form);
  if ("state" in parsed) return parsed.state;
  const ctx = await requireContext();
  if (!ctx.demo) return { ok: false, message: "Only available in the demo." };
  const deps = ctx.system();
  const convo = await one(deps.db, "conversations", { id: parsed.data.conversation_id });
  if (!convo || !normalizePhone(convo.phone)) return { ok: false, message: "Conversation not found." };
  const result = await receiveSms(deps, ctx, { from: convo.phone, body: parsed.data.body, sid: `demo-in-${crypto.randomUUID()}` });
  if (result.status === "stored" && result.wantsAi) await runReceptionist(deps, ctx, result.conversation.id, result.message.id);
  revalidatePath("/app", "layout");
  return { ok: true };
}
