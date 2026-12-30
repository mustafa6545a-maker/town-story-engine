import "server-only";
import { recoveredLeads } from "@/lib/services/stats";
import type { Ctx } from "./context";

export async function loadStatsData(ctx: Ctx, sinceIso?: string) {
  const bid = ctx.business.id;
  const since = sinceIso ? { created_at: { gte: sinceIso } } : {};
  const [calls, leads, inbound, convos, followUps] = await Promise.all([
    ctx.db.select("calls", { where: { business_id: bid, ...since } }),
    ctx.db.select("leads", { where: { business_id: bid, ...since }, order: { by: "created_at" } }),
    ctx.db.select("messages", { where: { business_id: bid, direction: "inbound", ...since } }),
    ctx.db.select("conversations", { where: { business_id: bid } }),
    ctx.db.select("follow_ups", { where: { business_id: bid } }),
  ]);
  return { calls, leads, recovered: recoveredLeads(leads, inbound, convos), followUps };
}
