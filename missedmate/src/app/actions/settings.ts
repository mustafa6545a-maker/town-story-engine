"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DuplicateError, one } from "@/lib/data/db";
import { entitlements } from "@/lib/domain/plans";
import { readHours } from "@/lib/hours-form";
import { parseForm, type ActionState } from "@/lib/form";
import { businessSchema, followUpSchema, inviteSchema, messagesSchema, phoneSettingsSchema, receptionistSchema } from "@/lib/schemas";
import { canManage, requireContext } from "@/lib/server/context";
import { env, has } from "@/lib/server/env";

const DENIED: ActionState = { ok: false, message: "Only owners and admins can change this." };
const saved = (message = "Saved.") => {
  revalidatePath("/app", "layout");
  return { ok: true, message };
};

async function saveSettings<S extends z.ZodType<object>>(schema: S, form: FormData): Promise<ActionState> {
  const parsed = parseForm(schema, form);
  if ("state" in parsed) return parsed.state;
  const ctx = await requireContext();
  if (!canManage(ctx.role)) return DENIED;
  await ctx.db.update("business_settings", { business_id: ctx.business.id }, parsed.data as object);
  return saved();
}

export async function saveReceptionist(_: ActionState, form: FormData) { return saveSettings(receptionistSchema, form); }
export async function saveMessages(_: ActionState, form: FormData) { return saveSettings(messagesSchema, form); }
export async function saveFollowUps(_: ActionState, form: FormData) { return saveSettings(followUpSchema, form); }
export async function savePhoneSettings(_: ActionState, form: FormData) { return saveSettings(phoneSettingsSchema, form); }

export async function saveHours(_: ActionState, form: FormData): Promise<ActionState> {
  const hours = readHours(form);
  if ("error" in hours) return { ok: false, message: hours.error };
  const ctx = await requireContext();
  if (!canManage(ctx.role)) return DENIED;
  await ctx.db.update("business_settings", { business_id: ctx.business.id }, { opening_hours: hours.hours });
  return saved("Opening hours saved.");
}

export async function saveBusiness(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(businessSchema, form);
  if ("state" in parsed) return parsed.state;
  const ctx = await requireContext();
  if (!canManage(ctx.role)) return DENIED;
  await ctx.db.update("businesses", { id: ctx.business.id }, parsed.data);
  return saved("Business details saved.");
}

export async function claimNumber(_: ActionState): Promise<ActionState> {
  const ctx = await requireContext();
  if (!canManage(ctx.role)) return DENIED;
  if (ctx.demo) return { ok: false, message: "The demo already has a pretend number." };
  if (!entitlements(ctx.subscription).active) return { ok: false, message: "Choose a plan under Billing first." };
  const number = await ctx.system().db.claimPhoneNumber(ctx.business.id);
  if (!number) return { ok: false, message: "No numbers are available right now. The service operator needs to add one." };
  return saved("Your MissedMate number is ready. Follow the steps below to connect it.");
}

export type InviteState = ActionState & { link?: string };

export async function inviteMember(_: InviteState, form: FormData): Promise<InviteState> {
  const parsed = parseForm(inviteSchema, form);
  if ("state" in parsed) return parsed.state;
  const ctx = await requireContext();
  if (!canManage(ctx.role)) return DENIED;
  if (ctx.demo) return { ok: false, message: "Invites are turned off in the demo." };
  const { db } = ctx.system();
  const bid = ctx.business.id;
  const limit = entitlements(ctx.subscription).members;
  const [members, pending] = await Promise.all([
    db.count("business_members", { where: { business_id: bid } }),
    db.select("business_invites", { where: { business_id: bid, accepted_at: null, expires_at: { gte: new Date().toISOString() } } }),
  ]);
  if (members + pending.filter((i) => i.email !== parsed.data.email).length >= limit) {
    return { ok: false, message: `Your plan includes ${limit} user${limit === 1 ? "" : "s"}. Upgrade under Billing to add more.` };
  }
  const row = { business_id: bid, ...parsed.data, token: randomBytes(24).toString("base64url"), expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(), accepted_at: null };
  try {
    await db.insert("business_invites", row);
  } catch (e) {
    if (!(e instanceof DuplicateError)) throw e;
    await db.update("business_invites", { business_id: bid, email: parsed.data.email }, row);
  }
  return { ...saved("Invite created. Send this link to your colleague; it works for 7 days."), link: `${env.appUrl()}/invite/${row.token}` };
}

export async function removeMember(memberId: string): Promise<ActionState> {
  const ctx = await requireContext();
  if (ctx.role !== "owner") return { ok: false, message: "Only the owner can remove people." };
  if (ctx.demo || !z.uuid().safeParse(memberId).success) return { ok: false, message: "That can't be removed." };
  const { db } = ctx.system();
  const member = await one(db, "business_members", { id: memberId, business_id: ctx.business.id });
  if (!member || member.role === "owner") return { ok: false, message: "The owner can't be removed." };
  await db.remove("business_members", { id: member.id });
  return saved("Removed.");
}

export async function acceptInvite(_: ActionState, form: FormData): Promise<ActionState> {
  const token = z.string().min(20).max(60).safeParse(form.get("token"));
  if (!token.success || !has.server()) return { ok: false, message: "This invite isn't valid." };
  const { getSession, liveDeps } = await import("@/lib/server/context");
  const user = await getSession();
  if (!user) return { ok: false, message: "Sign in first." };
  const { db } = liveDeps();
  const invite = await one(db, "business_invites", { token: token.data, accepted_at: null });
  if (!invite || new Date(invite.expires_at) < new Date()) return { ok: false, message: "This invite has expired or been used." };
  if (invite.email !== user.email?.toLowerCase()) return { ok: false, message: `This invite is for ${invite.email}. Sign in with that email.` };
  if (await one(db, "business_members", { user_id: user.id })) return { ok: false, message: "This account already belongs to a business." };
  await db.insert("business_members", { business_id: invite.business_id, user_id: user.id, role: invite.role } as Partial<import("@/lib/domain/types").Member>);
  await db.update("business_invites", { id: invite.id }, { accepted_at: new Date().toISOString() });
  return { ok: true, message: "You've joined. Open the dashboard to get started." };
}

