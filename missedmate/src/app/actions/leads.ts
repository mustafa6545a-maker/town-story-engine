"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { one } from "@/lib/data/db";
import { LEAD_STATUSES } from "@/lib/domain/types";
import { parseForm, type ActionState } from "@/lib/form";
import { leadSchema, noteSchema } from "@/lib/schemas";
import { canManage, requireContext } from "@/lib/server/context";
import { logActivity } from "@/lib/services/activity";
import { changeLeadStatus } from "@/lib/services/leads";

export async function createLead(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(leadSchema, form);
  if ("state" in parsed) return parsed.state;
  const ctx = await requireContext();
  const { estimated_value, status, ...fields } = parsed.data;
  const lead = await ctx.db.insert("leads", { ...fields, business_id: ctx.business.id, source: "manual", status, estimated_value_pence: estimated_value });
  // Activity is written by the server only; a failure there must not lose the lead.
  await logActivity(ctx.system().db, ctx.business.id, "lead_created", "Lead added by hand", lead.id).catch((e) => console.error(e));
  revalidatePath("/app", "layout");
  redirect(`/app/leads/${lead.id}`);
}

export async function updateLead(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(leadSchema, form);
  if ("state" in parsed) return parsed.state;
  const id = z.uuid().safeParse(form.get("lead_id"));
  const ctx = await requireContext();
  const lead = id.success ? await one(ctx.db, "leads", { id: id.data, business_id: ctx.business.id }) : null;
  if (!lead) return { ok: false, message: "Lead not found." };
  const { estimated_value, status, phone: _phone, ...fields } = parsed.data;
  void _phone;
  await ctx.db.update("leads", { id: lead.id, business_id: ctx.business.id }, { ...fields, estimated_value_pence: estimated_value });
  await applyStatus(ctx, lead.id, status);
  revalidatePath("/app", "layout");
  return { ok: true, message: "Lead saved." };
}

async function applyStatus(ctx: Awaited<ReturnType<typeof requireContext>>, leadId: string, status: (typeof LEAD_STATUSES)[number]) {
  const lead = await one(ctx.db, "leads", { id: leadId, business_id: ctx.business.id });
  if (!lead || lead.status === status) return !!lead;
  // Permission was proven by reading the lead as the user; follow-ups need server access.
  const { db, now } = ctx.system();
  await changeLeadStatus(db, ctx.settings, lead, status, now());
  await logActivity(db, ctx.business.id, "status_changed", `${lead.customer_name ?? "Lead"} marked ${status}`, lead.id);
  return true;
}

export async function setLeadStatus(leadId: string, status: string): Promise<ActionState> {
  const parsed = z.object({ leadId: z.uuid(), status: z.enum(LEAD_STATUSES) }).safeParse({ leadId, status });
  if (!parsed.success) return { ok: false, message: "Invalid status." };
  const ctx = await requireContext();
  const ok = await applyStatus(ctx, parsed.data.leadId, parsed.data.status);
  revalidatePath("/app", "layout");
  return ok ? { ok: true, message: `Marked ${status}.` } : { ok: false, message: "Lead not found." };
}

export async function addNote(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(noteSchema, form);
  if ("state" in parsed) return parsed.state;
  const ctx = await requireContext();
  if (!(await one(ctx.db, "leads", { id: parsed.data.lead_id, business_id: ctx.business.id }))) return { ok: false, message: "Lead not found." };
  await ctx.db.insert("lead_notes", { business_id: ctx.business.id, lead_id: parsed.data.lead_id, author_id: ctx.userId, body: parsed.data.body });
  revalidatePath(`/app/leads/${parsed.data.lead_id}`);
  return { ok: true, message: "Note added." };
}

export async function deleteLead(leadId: string): Promise<ActionState> {
  const ctx = await requireContext();
  if (!canManage(ctx.role)) return { ok: false, message: "Only owners and admins can delete leads." };
  if (!z.uuid().safeParse(leadId).success) return { ok: false, message: "Lead not found." };
  await ctx.db.remove("leads", { id: leadId, business_id: ctx.business.id });
  revalidatePath("/app", "layout");
  redirect("/app/leads");
}
