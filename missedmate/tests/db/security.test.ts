/** Runs against a local Supabase (`npm run db:start`). Proves tenants cannot see or change each other's data. */
import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { one } from "@/lib/data/db";
import { SupabaseDb } from "@/lib/data/supabase";
import { DEFAULT_HOURS } from "@/lib/domain/time";
import { loadAccount } from "@/lib/services/account";
import { finishCall, recordIncomingCall } from "@/lib/services/calls";
import { receiveSms } from "@/lib/services/inbound";
import { savePhoto } from "@/lib/services/photos";

const env = Object.fromEntries(execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
  .split("\n").filter(Boolean).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, opts);
const sys = new SupabaseDb(admin);
const run = Date.now();

async function signUp(tag: string) {
  const client = createClient(env.API_URL, env.ANON_KEY, opts);
  const { error } = await client.auth.signUp({ email: `${tag}-${run}@example.com`, password: "correct-horse-battery" });
  if (error) throw error;
  return client;
}
const makeBusiness = (c: SupabaseClient, name: string) =>
  c.rpc("create_business", {
    business: { name, owner_name: "O", email: "o@example.com", phone: "+447700900000", category: "plumber", postcode: "LS1 4AP" },
    settings: { opening_hours: DEFAULT_HOURS, missed_call_message: "Sorry we missed you, {business}", out_of_hours_message: "Closed, {business}" },
  });

let a: SupabaseClient, b: SupabaseClient, bidA: string, bidB: string, leadA: string;

beforeAll(async () => {
  [a, b] = [await signUp("a"), await signUp("b")];
  bidA = (await makeBusiness(a, "Alpha")).data as string;
  bidB = (await makeBusiness(b, "Bravo")).data as string;
  const { data } = await a.from("leads").insert({ business_id: bidA, phone: "+447700900111", source: "manual" }).select().single();
  leadA = data!.id;
});

describe("row level security", () => {
  it("onboarding creates one business, a trial and settings, only once", async () => {
    expect(bidA).toMatch(/^[0-9a-f-]{36}$/);
    const { data } = await a.from("subscriptions").select("status,plan");
    expect(data).toEqual([{ status: "trialing", plan: "professional" }]);
    expect((await makeBusiness(a, "Second")).error?.message).toContain("already exists");
  });

  it("each business sees only itself", async () => {
    for (const table of ["businesses", "business_members", "business_settings", "subscriptions", "leads"]) {
      const { data, error } = await b.from(table).select("*");
      expect(error).toBeNull();
      expect(JSON.stringify(data)).not.toContain(bidA);
    }
  });

  it("cannot write into another business", async () => {
    expect((await b.from("leads").insert({ business_id: bidA, phone: "+447700900222", source: "manual" })).error).not.toBeNull();
    expect((await b.from("leads").update({ status: "lost" }).eq("id", leadA).select()).data).toEqual([]);
    expect((await b.from("leads").delete().eq("id", leadA).select()).data).toEqual([]);
    expect((await b.from("business_settings").update({ ai_instructions: "x" }).eq("business_id", bidA).select()).data).toEqual([]);
    // Attaching a note to someone else's lead under your own business fails the composite foreign key.
    const { data: user } = await b.auth.getUser();
    expect((await b.from("lead_notes").insert({ business_id: bidB, lead_id: leadA, author_id: user.user!.id, body: "x" })).error).not.toBeNull();
  });

  it("members cannot change plan, phone number, membership or send messages directly", async () => {
    expect((await a.from("subscriptions").update({ plan: "business" }).eq("business_id", bidA)).error).not.toBeNull();
    expect((await a.from("businesses").update({ twilio_number: "+447700900001" }).eq("id", bidA)).error).not.toBeNull();
    expect((await a.from("business_members").insert({ business_id: bidB, user_id: (await a.auth.getUser()).data.user!.id, role: "owner" })).error).not.toBeNull();
    expect((await a.from("messages").insert({ business_id: bidA })).error).not.toBeNull();
    expect((await a.rpc("claim_phone_number", { bid: bidA })).error).not.toBeNull();
    expect((await a.rpc("claim_auto_reply", { bid: bidA, p_phone: "+447700900111", cooldown_minutes: 1 })).error).not.toBeNull();
  });

  it("signed-out visitors get nothing", async () => {
    const anon = createClient(env.API_URL, env.ANON_KEY, opts);
    for (const table of ["businesses", "leads", "messages", "phone_numbers", "customer_links"]) {
      expect((await anon.from(table).select("*")).data ?? []).toEqual([]);
    }
    expect((await anon.rpc("create_business", { business: {}, settings: {} })).error).not.toBeNull();
  });

  it("photos are private: no public URL and no direct download", async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
    expect((await savePhoto(sys, bidA, leadA, jpeg)).ok).toBe(true);
    const photo = (await one(sys, "lead_photos", { lead_id: leadA }))!;
    expect((await b.storage.from("lead-photos").download(photo.storage_path)).data).toBeNull();
    expect((await a.storage.from("lead-photos").download(photo.storage_path)).data).toBeNull();
    const res = await fetch(admin.storage.from("lead-photos").getPublicUrl(photo.storage_path).data.publicUrl);
    expect(res.ok).toBe(false);
    expect(await sys.getFile(photo.storage_path)).not.toBeNull();
  });
});

describe("server functions and the call pipeline on real Postgres", () => {
  it("claims an auto reply once per cooldown, even when raced", async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => sys.claimAutoReply(bidA, "+447700900333", 60)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("gives each pool number to one business only", async () => {
    await admin.from("phone_numbers").insert({ number: `+4477${String(run).slice(-8)}` });
    await admin.from("phone_numbers").update({ business_id: null }).is("business_id", null);
    const [x, y] = await Promise.all([sys.claimPhoneNumber(bidA), sys.claimPhoneNumber(bidB)]);
    expect([x, y].filter(Boolean).length).toBeGreaterThanOrEqual(1);
    expect(x === y && x !== null).toBe(false);
    if (x) expect(await sys.claimPhoneNumber(bidA)).toBe(x);
  });

  it("limits rates", async () => {
    const key = `test-${run}`;
    expect([await sys.rateLimit(key, 3600, 2), await sys.rateLimit(key, 3600, 2), await sys.rateLimit(key, 3600, 2)]).toEqual([true, true, false]);
  });

  it("turns a missed call into a lead and exactly one text, then honours STOP", async () => {
    await admin.from("businesses").update({ twilio_number: `+4478${String(run).slice(-8)}` }).eq("id", bidB);
    const sent: string[] = [];
    const deps = { db: sys, ai: null, appUrl: "https://example.test", now: () => new Date(), sms: { send: async (m: { body: string }) => { sent.push(m.body); return { ok: true as const, sid: `SM${run}-${sent.length}` }; } } };
    const account = (await loadAccount(sys, bidB))!;
    await recordIncomingCall(deps, bidB, `CA${run}`, "07700 900444");
    await recordIncomingCall(deps, bidB, `CA${run}`, "07700 900444");
    await Promise.all([1, 2, 3].map(() => finishCall(deps, account, `CA${run}`, { dialStatus: "no-answer" })));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("Bravo");
    expect(sent[0]).toContain("Reply STOP");
    expect(await sys.count("leads", { where: { business_id: bidB } })).toBe(1);
    expect((await one(sys, "calls", { twilio_call_sid: `CA${run}` }))?.auto_reply).toBe("sent");

    expect((await receiveSms(deps, account, { from: "+447700900444", body: "STOP", sid: `IN${run}` })).status).toBe("opted_out");
    expect((await receiveSms(deps, account, { from: "+447700900444", body: "STOP", sid: `IN${run}` })).status).toBe("duplicate");
    await recordIncomingCall(deps, bidB, `CB${run}`, "+447700900444");
    await finishCall(deps, account, `CB${run}`, { dialStatus: "no-answer" });
    expect(sent).toHaveLength(1);
    expect((await one(sys, "calls", { twilio_call_sid: `CB${run}` }))?.auto_reply).toBe("opted_out");
    // Search goes through PostgREST's filter syntax; punctuation must not break it.
    expect(await sys.select("leads", { where: { business_id: bidB }, search: { columns: ["phone", "customer_name"], term: "900444),(%" } })).toBeDefined();
  });
});
