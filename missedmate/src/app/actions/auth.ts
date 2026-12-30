"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { parseForm, type ActionState } from "@/lib/form";
import { emailSchema, passwordSchema, signInSchema, signUpSchema } from "@/lib/schemas";
import { DEMO_COOKIE } from "@/lib/server/context";
import { env, has } from "@/lib/server/env";
import { allow, clientIp } from "@/lib/server/limit";
import { userClient } from "@/lib/server/supabase";

const NOT_SET_UP: ActionState = { ok: false, message: "Accounts are not connected yet. Add your Supabase keys (see the README), or explore the demo." };
const TOO_MANY: ActionState = { ok: false, message: "Too many attempts. Wait a few minutes and try again." };
const safeNext = (v?: string) => (v && /^\/(app|invite|onboarding)(\/[\w-]*)*$/.test(v) ? v : "/app");

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(signUpSchema, form);
  if ("state" in parsed) return parsed.state;
  if (!has.supabase()) return NOT_SET_UP;
  if (!(await allow(`signup:${await clientIp()}`, 3600, 10))) return TOO_MANY;
  const { full_name, email, password } = parsed.data;
  const next = safeNext(String(form.get("next") || "/onboarding"));
  const supabase = await userClient();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name }, emailRedirectTo: `${env.appUrl()}/auth/confirm?next=${next}` } });
  if (error) return { ok: false, message: error.message, values: { full_name, email } };
  if (!data.session) return { ok: true, message: `Check ${email} for a link to confirm your account.` };
  (await cookies()).delete(DEMO_COOKIE);
  redirect(next);
}

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(signInSchema, form);
  if ("state" in parsed) return parsed.state;
  if (!has.supabase()) return NOT_SET_UP;
  const { email, password, next } = parsed.data;
  if (!(await allow(`signin:${await clientIp()}:${email}`, 900, 8))) return TOO_MANY;
  const { error } = await (await userClient()).auth.signInWithPassword({ email, password });
  if (error) return { ok: false, message: error.code === "email_not_confirmed" ? "Confirm your email first. Check your inbox for the link." : "Email or password is incorrect.", values: { email } };
  (await cookies()).delete(DEMO_COOKIE);
  redirect(safeNext(next));
}

export async function signOut() {
  if (has.supabase()) await (await userClient()).auth.signOut();
  (await cookies()).delete(DEMO_COOKIE);
  redirect("/login");
}

export async function requestPasswordReset(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(emailSchema, form);
  if ("state" in parsed) return parsed.state;
  if (!has.supabase()) return NOT_SET_UP;
  if (!(await allow(`reset:${await clientIp()}`, 3600, 5))) return TOO_MANY;
  await (await userClient()).auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${env.appUrl()}/auth/confirm?next=/reset-password` });
  // Same answer either way, so this cannot be used to discover who has an account.
  return { ok: true, message: "If that email has an account, a reset link is on its way." };
}

export async function updatePassword(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(passwordSchema, form);
  if ("state" in parsed) return parsed.state;
  if (!has.supabase()) return NOT_SET_UP;
  const supabase = await userClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: "This reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, message: error.message };
  redirect("/app");
}
