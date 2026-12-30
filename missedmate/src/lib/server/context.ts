import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { one, type Db } from "@/lib/data/db";
import type { MemoryDb } from "@/lib/data/memory";
import { SupabaseDb } from "@/lib/data/supabase";
import type { Role } from "@/lib/domain/types";
import { loadAccount, type Account } from "@/lib/services/account";
import { scriptedAssistant } from "@/lib/services/demo-assistant";
import { createDemoDb, DEMO_BUSINESS_ID, DEMO_USER_ID } from "@/lib/services/demo-seed";
import type { Deps } from "@/lib/services/deps";
import { env, has } from "./env";
import { anthropicAi, twilioSms } from "./providers";
import { adminClient, userClient } from "./supabase";

export const DEMO_COOKIE = "mm_demo";

/** Each demo visitor gets a private copy held in memory. It never touches the real database. */
const demos: Map<string, Promise<MemoryDb>> = ((globalThis as { __mmDemos?: Map<string, Promise<MemoryDb>> }).__mmDemos ??= new Map());
function demoDb(id: string) {
  let db = demos.get(id);
  if (!db) {
    if (demos.size >= 200) demos.delete(demos.keys().next().value!);
    demos.set(id, (db = createDemoDb()));
  }
  return db;
}

export function liveDeps(db: Db = new SupabaseDb(adminClient())): Deps {
  return { db, sms: twilioSms(), ai: anthropicAi(), appUrl: env.appUrl(), now: () => new Date() };
}

export type Ctx = Account & {
  demo: boolean;
  userId: string;
  role: Role;
  /** Reads and simple edits, limited to this business by Row Level Security. */
  db: Db;
  /** Server-side effects (sending texts and so on). Only use after checking permission. */
  system: () => Deps;
};

export const getSession = cache(async () => {
  if (!has.supabase()) return null;
  const { data } = await (await userClient()).auth.getUser();
  return data.user;
});

export const getContext = cache(async (): Promise<Ctx | null> => {
  const demoId = (await cookies()).get(DEMO_COOKIE)?.value;
  if (demoId && /^[0-9a-f-]{36}$/.test(demoId)) {
    const db = await demoDb(demoId);
    const account = (await loadAccount(db, DEMO_BUSINESS_ID))!;
    const sms = { send: async () => ({ ok: true as const, sid: `demo-${crypto.randomUUID()}` }) };
    return { ...account, demo: true, userId: DEMO_USER_ID, role: "owner", db, system: () => ({ db, sms, ai: scriptedAssistant, appUrl: env.appUrl(), now: () => new Date() }) };
  }
  const user = await getSession();
  if (!user) return null;
  const db = new SupabaseDb(await userClient());
  const member = await one(db, "business_members", { user_id: user.id });
  if (!member) return null;
  const account = await loadAccount(db, member.business_id);
  if (!account) return null;
  return {
    ...account, demo: false, userId: user.id, role: member.role, db,
    system: () => {
      if (!has.server()) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
      return liveDeps();
    },
  };
});

export async function requireContext(): Promise<Ctx> {
  const ctx = await getContext();
  if (ctx) return ctx;
  redirect((await getSession()) ? "/onboarding" : "/login");
}

export const canManage = (role: Role) => role === "owner" || role === "admin";
