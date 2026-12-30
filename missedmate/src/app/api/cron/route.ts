import { timingSafeEqual } from "node:crypto";
import { liveDeps } from "@/lib/server/context";
import { env, has } from "@/lib/server/env";
import { processFollowUps } from "@/lib/services/followups";
import { retryFailedMessages } from "@/lib/services/messaging";

function authorised(header: string | null) {
  const secret = env.cronSecret();
  if (secret.length < 16) return false;
  const a = Buffer.from(header ?? ""), b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Run every few minutes: due follow-ups and safe message retries. */
export async function GET(request: Request) {
  if (!authorised(request.headers.get("authorization"))) return new Response("Unauthorised", { status: 401 });
  if (!has.server()) return new Response("Database is not configured", { status: 503 });
  const deps = liveDeps();
  const followUps = await processFollowUps(deps);
  const retried = await retryFailedMessages(deps);
  const old = new Date(Date.now() - 30 * 86_400_000).toISOString();
  await deps.db.remove("webhook_events", { created_at: { lt: old } });
  return Response.json({ followUps, retried });
}
