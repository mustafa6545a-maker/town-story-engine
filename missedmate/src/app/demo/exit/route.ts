import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_COOKIE } from "@/lib/server/context";

export async function POST() {
  (await cookies()).delete(DEMO_COOKIE);
  redirect("/signup");
}
