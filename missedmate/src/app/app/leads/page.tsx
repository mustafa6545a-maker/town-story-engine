import { Download, Plus, Search, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { formatDate, timeAgo } from "@/lib/domain/time";
import { LEAD_STATUSES, URGENCIES, type LeadStatus, type Urgency } from "@/lib/domain/types";
import { formatGBP, formatPhone } from "@/lib/domain/uk";
import { SOURCE_LABEL, STATUS_TONE, URGENCY_TONE } from "@/lib/labels";
import { requireContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Leads" };
const SIZE = 25;
const SORTS = { newest: ["created_at", false], oldest: ["created_at", true], contact: ["last_contact_at", false], value: ["estimated_value_pence", false], name: ["customer_name", true] } as const;
type Params = { q?: string; status?: string; urgency?: string; source?: string; sort?: string; page?: string };

export default async function Leads({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const ctx = await requireContext();
  const sort = SORTS[(p.sort as keyof typeof SORTS) in SORTS ? (p.sort as keyof typeof SORTS) : "newest"];
  const page = Math.max(1, Math.floor(Number(p.page)) || 1);
  const query = {
    where: {
      business_id: ctx.business.id,
      ...(LEAD_STATUSES.includes(p.status as LeadStatus) ? { status: p.status as LeadStatus } : {}),
      ...(URGENCIES.includes(p.urgency as Urgency) ? { urgency: p.urgency as Urgency } : {}),
      ...(p.source && p.source in SOURCE_LABEL ? { source: p.source as keyof typeof SOURCE_LABEL } : {}),
    },
    search: p.q ? { columns: ["customer_name", "phone", "postcode", "job_description", "service", "email"] as ("customer_name" | "phone" | "postcode" | "job_description" | "service" | "email")[], term: p.q.replace(/^0(?=[\d ]+$)/, "").replace(/(?<=\d) (?=\d)/g, "") } : undefined,
  };
  const [leads, total] = await Promise.all([
    ctx.db.select("leads", { ...query, order: { by: sort[0], asc: sort[1] }, limit: SIZE, offset: (page - 1) * SIZE }),
    ctx.db.count("leads", query),
  ]);
  const filtered = !!(p.q || p.status || p.urgency || p.source);
  const href = (n: number) => `/app/leads?${new URLSearchParams({ ...(p as Record<string, string>), page: String(n) })}`;

  return (
    <>
      <PageHeader title="Leads" description={`${total} ${total === 1 ? "lead" : "leads"}${filtered ? " match" : ""}`}>
        <Button asChild variant="secondary"><a href="/api/export/leads" download><Download aria-hidden />Export CSV</a></Button>
        <Button asChild><Link href="/app/leads/new"><Plus aria-hidden />Add lead</Link></Button>
      </PageHeader>

      <form method="get" role="search" className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
        <input name="q" defaultValue={p.q} placeholder="Search name, phone, postcode, job" aria-label="Search leads" className="field col-span-2 md:col-span-1" />
        <select name="status" defaultValue={p.status ?? ""} aria-label="Status" className="field capitalize"><option value="">All statuses</option>{LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <select name="urgency" defaultValue={p.urgency ?? ""} aria-label="Urgency" className="field capitalize"><option value="">Any urgency</option>{URGENCIES.map((s) => <option key={s}>{s}</option>)}</select>
        <select name="source" defaultValue={p.source ?? ""} aria-label="Source" className="field"><option value="">All sources</option>{Object.entries(SOURCE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select name="sort" defaultValue={p.sort ?? "newest"} aria-label="Sort by" className="field">
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="contact">Last contacted</option><option value="value">Highest value</option><option value="name">Name</option>
        </select>
        <Button type="submit" variant="secondary" className="col-span-2 md:col-span-1"><Search aria-hidden />Apply</Button>
      </form>

      <Card className="overflow-hidden">
        {!leads.length ? (
          <Empty icon={Users} title={filtered ? "No leads match those filters" : "No leads yet"}
            action={<Button asChild size="sm" variant="secondary"><Link href={filtered ? "/app/leads" : "/app/leads/new"}>{filtered ? "Clear filters" : "Add your first lead"}</Link></Button>}>
            {filtered ? "Try a different search." : "Missed callers are added automatically, or you can add one by hand."}
          </Empty>
        ) : (
          <>
            <ul className="divide-y divide-line md:hidden">
              {leads.map((l) => (
                <li key={l.id}>
                  <Link href={`/app/leads/${l.id}`} className="block px-4 py-3 active:bg-hover">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{l.customer_name ?? formatPhone(l.phone)}</span>
                      <Badge tone={STATUS_TONE[l.status]}>{l.status}</Badge>
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-muted">{l.job_description ?? "No job details yet"}</span>
                    <span className="mt-1 block text-xs text-faint">{[l.postcode, l.urgency === "unknown" ? null : `${l.urgency} urgency`, timeAgo(l.created_at)].filter(Boolean).join(" · ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <table className="hidden w-full text-sm md:table">
              <thead className="border-b border-line text-left text-xs text-faint">
                <tr>{["Customer", "Job", "Postcode", "Urgency", "Status", "Value", "Created"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {leads.map((l) => (
                  <tr key={l.id} className="hover:bg-hover">
                    <td className="px-4 py-3">
                      <Link href={`/app/leads/${l.id}`} className="font-medium hover:underline">{l.customer_name ?? formatPhone(l.phone)}</Link>
                      {l.customer_name && <span className="block text-xs text-faint">{formatPhone(l.phone)}</span>}
                    </td>
                    <td className="max-w-56 truncate px-4 py-3 text-muted">{l.job_description ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{l.postcode ?? "—"}</td>
                    <td className="px-4 py-3">{l.urgency === "unknown" ? <span className="text-faint">—</span> : <Badge tone={URGENCY_TONE[l.urgency]}>{l.urgency}</Badge>}</td>
                    <td className="px-4 py-3"><Badge tone={STATUS_TONE[l.status]}>{l.status}</Badge></td>
                    <td className="px-4 py-3 tabular-nums">{formatGBP(l.estimated_value_pence)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>
      {total > SIZE && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm text-muted">
          {page > 1 ? <Button asChild variant="secondary" size="sm"><Link href={href(page - 1)}>Previous</Link></Button> : <span />}
          <span>Page {page} of {Math.ceil(total / SIZE)}</span>
          {page * SIZE < total ? <Button asChild variant="secondary" size="sm"><Link href={href(page + 1)}>Next</Link></Button> : <span />}
        </nav>
      )}
    </>
  );
}
