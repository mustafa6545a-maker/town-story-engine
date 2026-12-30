import { Activity as ActivityIcon, CheckCircle2, Circle, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SimulateCall } from "@/components/app/demo-simulator";
import { PageHeader, Stats } from "@/components/app/page";
import { AutoRefresh } from "@/components/app/refresh";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { timeAgo } from "@/lib/domain/time";
import { formatGBP, formatPhone } from "@/lib/domain/uk";
import { STATUS_TONE } from "@/lib/labels";
import { requireContext, type Ctx } from "@/lib/server/context";
import { has } from "@/lib/server/env";
import { loadStatsData } from "@/lib/server/queries";
import { sumValue } from "@/lib/services/stats";

export const metadata: Metadata = { title: "Overview" };

function Checklist({ ctx }: { ctx: Ctx }) {
  const steps = [
    { done: true, label: "Create your business", href: "/app/settings" },
    { done: !!ctx.business.twilio_number, label: "Get your MissedMate number", href: "/app/settings#phone" },
    { done: has.twilio(), label: "Text messaging connected (service operator)", href: "/app/settings#connections" },
    { done: has.ai(), label: "AI receptionist connected (service operator)", href: "/app/settings#connections" },
  ];
  if (steps.every((s) => s.done)) return null;
  return (
    <Card className="mb-6">
      <CardHeader title="Finish setting up" />
      <ul className="p-2">
        {steps.map((s) => (
          <li key={s.label}>
            <Link href={s.href} className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-hover">
              {s.done ? <CheckCircle2 aria-label="Done" className="size-4 text-good" /> : <Circle aria-label="To do" className="size-4 text-faint" />}
              <span className={s.done ? "text-muted line-through" : ""}>{s.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function Overview() {
  const ctx = await requireContext();
  const bid = ctx.business.id;
  const [data, activity, pending] = await Promise.all([
    loadStatsData(ctx),
    ctx.db.select("activity_logs", { where: { business_id: bid }, order: { by: "created_at" }, limit: 10 }),
    ctx.db.count("follow_ups", { where: { business_id: bid, status: "pending" } }),
  ]);
  const recent = data.leads.slice(0, 6);
  return (
    <>
      <AutoRefresh seconds={30} />
      <PageHeader title="Overview" description="All figures come from your records, since you joined." />
      {ctx.demo ? <SimulateCall /> : <Checklist ctx={ctx} />}
      <Stats items={[
        { label: "Incoming calls", value: data.calls.length },
        { label: "Missed calls", value: data.calls.filter((c) => c.status === "missed").length },
        { label: "Recovered leads", value: data.recovered.length, hint: "Missed callers who replied or moved forward" },
        { label: "New enquiries", value: data.leads.filter((l) => l.status === "new").length, hint: "Not yet contacted" },
        { label: "Pending follow-ups", value: pending },
        { label: "Recovered opportunity", value: formatGBP(sumValue(data.recovered)), hint: "Your own estimates, excluding lost leads" },
      ]} />
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Recent leads" action={<Button asChild variant="ghost" size="sm"><Link href="/app/leads">View all</Link></Button>} />
          {recent.length ? (
            <ul className="divide-y divide-line">
              {recent.map((l) => (
                <li key={l.id}>
                  <Link href={`/app/leads/${l.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-hover">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{l.customer_name ?? formatPhone(l.phone)}</span>
                      <span className="block truncate text-sm text-muted">{l.job_description ?? "No job details yet"}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Badge tone={STATUS_TONE[l.status]}>{l.status}</Badge>
                      <span className="text-xs text-faint">{timeAgo(l.created_at)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={Users} title="No leads yet" action={<Button asChild size="sm" variant="secondary"><Link href="/app/leads/new">Add a lead</Link></Button>}>
              Missed callers appear here automatically once your number is connected.
            </Empty>
          )}
        </Card>
        <Card>
          <CardHeader title="Recent activity" />
          {activity.length ? (
            <ol className="space-y-3 p-5">
              {activity.map((a) => (
                <li key={a.id} className="flex gap-3 text-sm">
                  <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-line-strong" />
                  <span className="min-w-0 flex-1">{a.lead_id ? <Link className="hover:underline" href={`/app/leads/${a.lead_id}`}>{a.summary}</Link> : a.summary}</span>
                  <time dateTime={a.created_at} className="shrink-0 text-xs text-faint">{timeAgo(a.created_at)}</time>
                </li>
              ))}
            </ol>
          ) : <Empty icon={ActivityIcon} title="Nothing has happened yet">Calls, texts and changes will be listed here.</Empty>}
        </Card>
      </div>
    </>
  );
}
