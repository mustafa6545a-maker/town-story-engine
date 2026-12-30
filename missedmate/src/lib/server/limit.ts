import "server-only";
import { headers } from "next/headers";
import { MemoryDb } from "@/lib/data/memory";
import { SupabaseDb } from "@/lib/data/supabase";
import { has } from "./env";
import { adminClient } from "./supabase";

const local = new MemoryDb();

/** Fixed-window limit, stored in the database when available so it holds across servers. */
export async function allow(key: string, windowSeconds: number, max: number) {
  const db = has.server() ? new SupabaseDb(adminClient()) : local;
  return db.rateLimit(key, windowSeconds, max);
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
