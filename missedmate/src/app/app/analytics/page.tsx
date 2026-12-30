import { BarChart3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { TimeChart } from "@/components/app/charts";
import { PageHeader, Stats } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { londonDate } from "@/lib/domain/time";
import { formatGBP } from "@/lib/domain/uk";
import { SOURCE_LABEL } from "@/lib/labels";
import { requireContext } from "@/lib/server/context";
import { loadStatsData } from "@/lib/server/queries";
import { summarise } from "@/lib/services/stats";

export const metadata: Metadata = { title: "Analytics" };
const valid = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

export default async function Analytics({ searchParams }: { searchParams: Promise<{ days?: string; from?: string; to?: string }> }) {
  const p = await searchParams;
  const ctx = await requireContext();
  const now = new Date();
  const today = londonDate(now);
  const back = (n: number) => londonDate(new Date(now.getTime() - (n - 1) * 86_400_000));
  const custom = valid(p.from) && valid(p.to) && p.from! <= p.to!;
  const days = [7, 30, 90].includes(Number(p.days)) ? Number(p.days) : 30;
  // Charts are limited to 400 days, so clamp the start to match the totals.
  const floor = custom ? new Date(Date.parse(p.to!) - 399 * 86_400_000).toISOString().slice(0, 10) : "";
  const range = custom ? { from: p.from! > floor ? p.from! : floor, to: p.to! } : { from: back(days), to: today };
  const s = summarise(range, await loadStatsData(ctx));
  const empty = !s.incoming && !s.leads && !s.followUps;

  return (
    <>
      <PageHeader title="Analytics" description="Built from your own calls and leads. Dates are UK time.">
        {[7, 30, 90].map((d) => <Button key={d} asChild size="sm" variant={!custom && days === d ? "secondary" : "ghost"}><Link href={`/app/analytics?days=${d}`} aria-current={!custom && days === d ? "page" : undefined}>{d} days</Link></Button>)}
      </PageHeader>
      <form method="get" className="mb-6 flex flex-wrap items-end gap-2 text-sm">
        <label className="space-y-1 text-muted">From<input type="date" name="from" defaultValue={range.from} max={today} className="field block h-9 w-auto" /></label>
        <label className="space-y-1 text-muted">To<input type="date" name="to" defaultValue={range.to} max={today} className="field block h-9 w-auto" /></label>
        <Button type="submit" variant="secondary">Apply dates</Button>
      </form>
      {empty ? (
        <Card><Empty icon={BarChart3} title="No data for these dates">Charts appear once calls or leads are recorded.</Empty></Card>
      ) : (
        <>
          <Stats items={[
            { label: "Incoming calls", value: s.incoming },
            { label: "Missed calls", value: s.missed },
            { label: "Leads recovered", value: s.recovered },
            { label: "Conversion rate", value: s.conversion == null ? "—" : `${Math.round(s.conversion * 100)}%`, hint: "Leads from these dates now booked or completed" },
            { label: "Opportunity value", value: formatGBP(s.value), hint: "Your estimates, all leads not lost" },
            { label: "Follow-ups sent", value: s.followUps },
          ]} />
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="lg:col-span-2">
              <CardHeader title="Calls over time" />
              <TimeChart title="Incoming and missed calls per day" data={s.series} series={[{ key: "incoming", label: "Incoming", color: "#338ced" }, { key: "missed", label: "Missed", color: "#e76624" }]} />
            </Card>
            <Card><CardHeader title="Leads recovered" /><TimeChart title="Leads recovered per day" data={s.series} series={[{ key: "recovered", label: "Recovered", color: "#338ced" }]} /></Card>
            <Card><CardHeader title="Follow-up activity" /><TimeChart title="Follow-ups sent per day" data={s.series} series={[{ key: "followUps", label: "Sent", color: "#338ced" }]} /></Card>
            <Card className="lg:col-span-2">
              <CardHeader title="Lead sources" />
              {s.sources.length ? (
                <ul className="space-y-3 p-5">
                  {s.sources.map((x) => (
                    <li key={x.source} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3 text-sm">
                      <span className="text-muted">{SOURCE_LABEL[x.source]}</span>
                      <span className="h-2 rounded-r bg-accent" style={{ width: `${(x.count / Math.max(...s.sources.map((y) => y.count))) * 100}%` }} />
                      <span className="text-right tabular-nums">{x.count}</span>
                    </li>
                  ))}
                </ul>
              ) : <Empty icon={BarChart3} title="No leads in these dates" />}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
