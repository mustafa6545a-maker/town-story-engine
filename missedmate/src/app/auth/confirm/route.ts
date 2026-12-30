import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { DEMO_COOKIE } from "@/lib/server/context";
import { has } from "@/lib/server/env";
import { userClient } from "@/lib/server/supabase";

/** Lands the links in sign-up confirmation and password reset emails. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const next = url.searchParams.get("next") ?? "/app";
  const safe = /^\/[a-z][\w/-]*$/i.test(next) ? next : "/app";
  if (!has.supabase()) redirect("/login");
  const supabase = await userClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && (type === "signup" || type === "recovery" || type === "email")
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("missing code") };
  if (error) redirect("/login?error=link");
  (await cookies()).delete(DEMO_COOKIE);
  redirect(safe);
}
