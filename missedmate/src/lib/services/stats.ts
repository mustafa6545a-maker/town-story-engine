import { londonDate } from "@/lib/domain/time";
import type { Call, FollowUp, Lead, Message } from "@/lib/domain/types";

/**
 * A lead counts as recovered when it began as a missed call and the customer then
 * replied, or the business moved it forward to quoted, booked or completed.
 */
export function recoveredLeads(leads: Lead[], inbound: Pick<Message, "conversation_id">[], convos: { id: string; lead_id: string }[]) {
  const byConvo = new Map(convos.map((c) => [c.id, c.lead_id]));
  const replied = new Set(inbound.map((m) => byConvo.get(m.conversation_id)));
  return leads.filter((l) => l.source === "missed_call" && (replied.has(l.id) || ["quoted", "booked", "completed"].includes(l.status)));
}

export const sumValue = (leads: Lead[]) => leads.filter((l) => l.status !== "lost").reduce((n, l) => n + (l.estimated_value_pence ?? 0), 0);

export function dayRange(from: string, to: string) {
  const days: string[] = [];
  for (let t = Date.parse(`${from}T12:00:00Z`); t <= Date.parse(`${to}T12:00:00Z`) && days.length < 400; t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}

export function summarise(
  range: { from: string; to: string },
  data: { calls: Call[]; leads: Lead[]; recovered: Lead[]; followUps: FollowUp[] },
) {
  const inRange = (iso: string) => {
    const d = londonDate(iso);
    return d >= range.from && d <= range.to;
  };
  const calls = data.calls.filter((c) => inRange(c.created_at));
  const leads = data.leads.filter((l) => inRange(l.created_at));
  const recovered = data.recovered.filter((l) => inRange(l.created_at));
  const followUps = data.followUps.filter((f) => f.status === "sent" && f.processed_at && inRange(f.processed_at));
  const days = dayRange(range.from, range.to);
  const series = days.map((date) => ({
    date,
    incoming: calls.filter((c) => londonDate(c.created_at) === date).length,
    missed: calls.filter((c) => c.status === "missed" && londonDate(c.created_at) === date).length,
    recovered: recovered.filter((l) => londonDate(l.created_at) === date).length,
    followUps: followUps.filter((f) => londonDate(f.processed_at!) === date).length,
  }));
  const won = leads.filter((l) => l.status === "booked" || l.status === "completed").length;
  const sources = (["missed_call", "sms", "manual", "web"] as const).map((s) => ({ source: s, count: leads.filter((l) => l.source === s).length })).filter((s) => s.count);
  return {
    series, sources,
    incoming: calls.length,
    missed: calls.filter((c) => c.status === "missed").length,
    leads: leads.length,
    recovered: recovered.length,
    followUps: followUps.length,
    conversion: leads.length ? won / leads.length : null,
    value: sumValue(leads),
    recoveredValue: sumValue(recovered),
  };
}
