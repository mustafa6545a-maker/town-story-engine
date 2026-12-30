import { z } from "zod";
import { CATEGORIES } from "@/lib/domain/categories";
import { LEAD_STATUSES, URGENCIES } from "@/lib/domain/types";
import { isDialable, normalizePhone, normalizePostcode } from "@/lib/domain/uk";

const text = (label: string, min = 1, max = 120) =>
  z.string().trim().min(1, `Enter ${label.toLowerCase()}`).min(min, `${label} must be at least ${min} characters`).max(max, `${label} is too long`);
const optional = (max: number) => z.string().trim().max(max, "Too long").transform((v) => v || null);
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));
const phone = z.string().transform((v, c) => {
  const n = normalizePhone(v);
  if (!n) c.addIssue({ code: "custom", message: "Enter a valid phone number, e.g. 07700 900123" });
  return n ?? "";
});
const businessPhone = phone.refine((n) => !n || isDialable(n), "Use a UK landline or mobile number");
const postcode = z.string().transform((v, c) => {
  const p = normalizePostcode(v);
  if (!p) c.addIssue({ code: "custom", message: "Enter a full UK postcode, e.g. LS1 4AP" });
  return p ?? "";
});
const pounds = z.string().trim().transform((v, c) => {
  if (!v) return null;
  const n = Number(v.replace(/[£,]/g, ""));
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) {
    c.addIssue({ code: "custom", message: "Enter an amount in pounds" });
    return null;
  }
  return Math.round(n * 100);
});
const int = (min: number, max: number) => z.coerce.number("Enter a number").int("Use a whole number").min(min, `Minimum ${min}`).max(max, `Maximum ${max}`);
export const checkbox = z.string().optional().transform((v) => v === "on" || v === "true");
const password = z.string().min(10, "Use at least 10 characters").max(72, "Too long");

export const signUpSchema = z.object({ full_name: text("Your name", 2), email, password });
export const signInSchema = z.object({ email, password: z.string().min(1, "Enter your password"), next: z.string().optional() });
export const emailSchema = z.object({ email });
export const passwordSchema = z.object({ password, confirm_password: z.string() }).refine((v) => v.password === v.confirm_password, { path: ["confirm_password"], message: "Passwords don't match" });

export const businessSchema = z.object({
  name: text("Business name", 2),
  owner_name: text("Owner name", 2),
  email,
  phone: businessPhone,
  category: z.enum(Object.keys(CATEGORIES) as [string, ...string[]], "Choose a category"),
  postcode,
});
export const styleSchema = z.enum(["friendly", "professional", "concise"]);

export const leadSchema = z.object({
  customer_name: optional(100),
  phone,
  email: z.union([z.literal("").transform(() => null), email]),
  postcode: z.union([z.literal("").transform(() => null), postcode]),
  service: optional(120),
  job_description: optional(2000),
  urgency: z.enum(URGENCIES),
  status: z.enum(LEAD_STATUSES),
  estimated_value: pounds,
});

export const noteSchema = z.object({ lead_id: z.uuid(), body: text("A note", 1, 4000) });
export const replySchema = z.object({ conversation_id: z.uuid(), body: text("A message", 1, 640) });

export const receptionistSchema = z.object({
  ai_enabled: checkbox,
  response_style: styleSchema,
  ai_instructions: z.string().trim().max(1500, "Keep instructions under 1,500 characters"),
  service_area: z.string().trim().max(200, "Too long"),
  emergency_available: checkbox,
  emergency_instructions: z.string().trim().max(240, "Keep this under 240 characters so it fits in a text"),
});
export const messagesSchema = z.object({
  auto_reply_enabled: checkbox,
  send_outside_hours: checkbox,
  cooldown_minutes: int(15, 10080),
  missed_call_message: text("Message", 10, 400),
  out_of_hours_message: text("Message", 10, 400),
});
export const followUpSchema = z.object({
  no_reply_follow_up: checkbox, no_reply_hours: int(1, 168),
  owner_reminder: checkbox, owner_reminder_hours: int(1, 168),
  quote_follow_up: checkbox, quote_follow_up_days: int(1, 60),
  owner_alerts_sms: checkbox,
});
export const phoneSettingsSchema = z.object({ call_mode: z.enum(["ring_first", "forwarded"]), ring_seconds: int(5, 45), call_screening: checkbox });
export const inviteSchema = z.object({ email, role: z.enum(["admin", "member"]) });
export const manualNumberSchema = z.object({ phone });
