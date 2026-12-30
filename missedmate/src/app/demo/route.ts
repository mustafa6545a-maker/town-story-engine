import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_COOKIE } from "@/lib/server/context";

export async function GET(request: Request) {
  // Link previews and prefetches must not create demo sessions.
  if (request.headers.get("next-router-prefetch") || request.headers.get("purpose") === "prefetch") return new Response(null, { status: 204 });
  (await cookies()).set(DEMO_COOKIE, crypto.randomUUID(), { httpOnly: true, sameSite: "lax", secure: new URL(request.url).protocol === "https:", path: "/", maxAge: 7200 });
  redirect("/app");
}
