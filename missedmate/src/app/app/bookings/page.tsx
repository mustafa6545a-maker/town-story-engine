import { CalendarClock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BookingActions } from "@/components/app/booking-actions";
import { PageHeader } from "@/components/app/page";
import { AutoRefresh } from "@/components/app/refresh";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { formatSlot } from "@/lib/domain/time";
import type { Booking, Lead } from "@/lib/domain/types";
import { formatPhone } from "@/lib/domain/uk";
import { BOOKING_LABEL } from "@/lib/labels";
import { requireContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Bookings" };

function Row({ b, lead }: { b: Booking; lead?: Lead }) {
  const open = ["requested", "time_suggested", "customer_agreed"].includes(b.status);
  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="text-sm">
          <p className="font-medium">{formatSlot(b.requested_at)}</p>
          <p className="text-muted"><Link href={`/app/leads/${b.lead_id}`} className="hover:underline">{lead?.customer_name ?? formatPhone(lead?.phone)}</Link>{lead?.job_description ? ` · ${lead.job_description}` : ""}</p>
          {b.suggested_at && <p className="text-muted">You suggested {formatSlot(b.suggested_at)}</p>}
          {b.notes && <p className="text-faint">{b.notes}</p>}
        </div>
        <Badge tone={BOOKING_LABEL[b.status][1]} className="normal-case">{BOOKING_LABEL[b.status][0]}</Badge>
      </div>
      {open && <BookingActions id={b.id} />}
    </li>
  );
}

export default async function Bookings() {
  const ctx = await requireContext();
  const bookings = await ctx.db.select("bookings", { where: { business_id: ctx.business.id }, order: { by: "requested_at", asc: true }, limit: 500 });
  const leads = bookings.length ? await ctx.db.select("leads", { where: { business_id: ctx.business.id, id: bookings.map((b) => b.lead_id) } }) : [];
  const byId = new Map(leads.map((l) => [l.id, l]));
  const open = bookings.filter((b) => ["requested", "time_suggested", "customer_agreed"].includes(b.status));
  const rest = bookings.filter((b) => !open.includes(b)).reverse();
  return (
    <>
      <AutoRefresh seconds={30} />
      <PageHeader title="Bookings" description="A request is not an appointment until you accept it." />
      <Card className="mb-6">
        <CardHeader title="Waiting for a decision" />
        {open.length ? <ul className="divide-y divide-line">{open.map((b) => <Row key={b.id} b={b} lead={byId.get(b.lead_id)} />)}</ul>
          : <Empty icon={CalendarClock} title="No requests waiting">Customers can ask for a time by text or through their private link.</Empty>}
      </Card>
      {rest.length > 0 && (
        <Card><CardHeader title="Decided" /><ul className="divide-y divide-line">{rest.map((b) => <Row key={b.id} b={b} lead={byId.get(b.lead_id)} />)}</ul></Card>
      )}
    </>
  );
}
