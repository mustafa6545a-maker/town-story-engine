import "server-only";
import twilio from "twilio";
import { one } from "@/lib/data/db";
import { loadAccount, type Account } from "@/lib/services/account";
import type { Deps } from "@/lib/services/deps";
import { liveDeps } from "./context";
import { env, has } from "./env";

type Handler = (params: Record<string, string>, deps: Deps, url: URL) => Promise<Response>;

export const xml = (body = "") => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { headers: { "Content-Type": "text/xml" } });
export const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
export const say = (text: string) => `<Say voice="Polly.Amy" language="en-GB">${esc(text)}</Say>`;
export const hookUrl = (path: string) => `${env.appUrl()}/api/twilio/${path}`;

/** Rejects anything that was not signed by Twilio with our auth token. */
export function twilioRoute(handler: Handler) {
  return async function POST(request: Request) {
    if (!has.twilio() || !has.server()) return new Response("Twilio is not configured", { status: 503 });
    const url = new URL(request.url);
    const params = Object.fromEntries([...(await request.formData()).entries()].map(([k, v]) => [k, String(v)]));
    // Sign against the public address Twilio was given, not the internal one behind a proxy.
    const signed = `${env.appUrl()}${url.pathname}${url.search}`;
    const signature = request.headers.get("x-twilio-signature") ?? "";
    if (!twilio.validateRequest(env.twilioToken(), signature, signed, params)) return new Response("Invalid signature", { status: 403 });
    try {
      return await handler(params, liveDeps(), url);
    } catch (e) {
      console.error(`twilio ${url.pathname} failed`, e instanceof Error ? e.message : e);
      return new Response("Temporary error", { status: 500 });
    }
  };
}

export async function accountByNumber(deps: Deps, number: string | undefined): Promise<Account | null> {
  if (!number) return null;
  const business = await one(deps.db, "businesses", { twilio_number: number });
  return business ? loadAccount(deps.db, business.id) : null;
}
