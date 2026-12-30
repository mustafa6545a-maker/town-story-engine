import { PhoneMissed } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page";
import { AutoRefresh } from "@/components/app/refresh";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { formatDateTime } from "@/lib/domain/time";
import { formatPhone } from "@/lib/domain/uk";
import { requireContext } from "@/lib/server/context";
import { AUTO_REPLY_LABELS } from "@/lib/services/calls";

export const metadata: Metadata = { title: "Missed calls" };
const SIZE = 50;

export default async function Calls({ searchParams }: { searchParams: Promise<{ all?: string; page?: string }> }) {
  const p = await searchParams;
  const ctx = await requireContext();
  const all = p.all === "1";
  const page = Math.max(1, Math.floor(Number(p.page)) || 1);
  const where = { business_id: ctx.business.id, ...(all ? {} : { status: "missed" as const }) };
  const [calls, total] = await Promise.all([
    ctx.db.select("calls", { where, order: { by: "created_at" }, limit: SIZE, offset: (page - 1) * SIZE }),
    ctx.db.count("calls", { where }),
  ]);
  const link = (n: number) => `/app/calls?${all ? "all=1&" : ""}page=${n}`;
  return (
    <>
      <AutoRefresh />
      <PageHeader title="Missed calls" description="What happened to each call, and whether a text went out.">
        <Button asChild variant={all ? "ghost" : "secondary"} size="sm"><Link href="/app/calls" aria-current={all ? undefined : "page"}>Missed only</Link></Button>
        <Button asChild variant={all ? "secondary" : "ghost"} size="sm"><Link href="/app/calls?all=1" aria-current={all ? "page" : undefined}>All calls</Link></Button>
      </PageHeader>
      <Card>
        {!calls.length ? (
          <Empty icon={PhoneMissed} title={all ? "No calls yet" : "No missed calls"}>Calls to your MissedMate number are listed here.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {calls.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
                <span className="min-w-40 flex-1">
                  <span className="block font-medium">{formatPhone(c.from_number)}</span>
                  <time className="text-xs text-faint">{formatDateTime(c.created_at)}</time>
                </span>
                <Badge tone={c.status === "missed" ? "bad" : c.status === "answered" ? "good" : "neutral"}>{c.status}</Badge>
                {c.auto_reply && <Badge tone={c.auto_reply === "sent" ? "accent" : ["failed", "subscription", "limit", "no_provider", "no_number"].includes(c.auto_reply) ? "warn" : "neutral"} className="normal-case">{AUTO_REPLY_LABELS[c.auto_reply] ?? c.auto_reply}</Badge>}
                <span className="flex gap-2">
                  {c.from_number && <Button asChild size="sm" variant="ghost"><a href={`tel:${c.from_number}`}>Call back</a></Button>}
                  {c.lead_id && <Button asChild size="sm" variant="secondary"><Link href={`/app/leads/${c.lead_id}`}>View lead</Link></Button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {total > SIZE && (
        <nav aria-label="Pagination" className="mt-4 flex justify-between">
          {page > 1 ? <Button asChild variant="secondary" size="sm"><Link href={link(page - 1)}>Newer</Link></Button> : <span />}
          {page * SIZE < total && <Button asChild variant="secondary" size="sm"><Link href={link(page + 1)}>Older</Link></Button>}
        </nav>
      )}
    </>
  );
}
