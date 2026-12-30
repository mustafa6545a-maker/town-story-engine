import { londonDate } from "@/lib/domain/time";
import { formatPhone } from "@/lib/domain/uk";
import { getContext } from "@/lib/server/context";

// Quote every cell, and defuse values a spreadsheet would run as a formula.
const cell = (v: unknown) => {
  const s = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export async function GET() {
  const ctx = await getContext();
  if (!ctx) return new Response("Unauthorised", { status: 401 });
  const leads = await ctx.db.select("leads", { where: { business_id: ctx.business.id }, order: { by: "created_at" } });
  const rows = [["Name", "Phone", "Email", "Postcode", "Service", "Job", "Status", "Urgency", "Value (GBP)", "Source", "Created"],
    ...leads.map((l) => [l.customer_name, formatPhone(l.phone), l.email, l.postcode, l.service, l.job_description, l.status, l.urgency, l.estimated_value_pence == null ? "" : l.estimated_value_pence / 100, l.source, londonDate(l.created_at)])];
  return new Response(rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="leads-${londonDate(new Date())}.csv"`, "Cache-Control": "no-store" },
  });
}
