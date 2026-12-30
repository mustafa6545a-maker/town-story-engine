import type { Metadata } from "next";
import { Card, CardHeader } from "@/components/ui/card";
import { one } from "@/lib/data/db";
import { formatSlot } from "@/lib/domain/time";
import { formatPhone } from "@/lib/domain/uk";
import { liveDeps } from "@/lib/server/context";
import { has } from "@/lib/server/env";
import { resolveCustomerLink } from "@/lib/services/links";
import { AcceptSuggestion, PhotoUpload, RequestForm } from "./forms";

export const metadata: Metadata = { title: "Your enquiry", robots: { index: false, follow: false } };

/** The customer's private page. It shows only what they need: no notes, no history. */
export default async function CustomerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = has.server() ? liveDeps().db : null;
  const link = db ? await resolveCustomerLink(db, token) : null;
  if (!db || !link) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div><h1 className="text-lg font-semibold">This link isn&apos;t available</h1><p className="mt-2 text-sm text-muted">It may have expired. Reply to the text message and ask for a new one.</p></div>
      </main>
    );
  }
  const [business, booking] = await Promise.all([
    one(db, "businesses", { id: link.business_id }),
    db.select("bookings", { where: { business_id: link.business_id, lead_id: link.lead_id }, order: { by: "created_at" }, limit: 1 }).then((r) => r[0]),
  ]);
  const status = booking && {
    requested: `You asked for ${formatSlot(booking.requested_at)}. Waiting for the business to reply.`,
    time_suggested: booking.suggested_at ? `They can't do ${formatSlot(booking.requested_at)}, and suggest ${formatSlot(booking.suggested_at)}.` : "",
    customer_agreed: booking.suggested_at ? `You agreed to ${formatSlot(booking.suggested_at)}. Waiting for them to confirm.` : "",
    accepted: `Accepted: ${formatSlot(booking.requested_at)}.`,
    declined: "They couldn't do that time. You can ask for another.",
    cancelled: "That request was cancelled.",
  }[booking.status];

  return (
    <main className="mx-auto max-w-md space-y-5 px-5 py-8">
      <header>
        <h1 className="text-xl font-semibold">{business?.name}</h1>
        <p className="mt-1 text-sm text-muted">Add photos of the job or ask for a time.</p>
      </header>
      <Card><CardHeader title="Photos of the job" /><div className="p-5"><PhotoUpload token={token} /></div></Card>
      <Card>
        <CardHeader title="Booking request" description="This is a request. It isn't booked until the business accepts it." />
        <div className="space-y-4 p-5">
          {status && <p className="rounded-md border border-line bg-bg p-3 text-sm">{status}</p>}
          {booking?.status === "time_suggested" && booking.suggested_at && <AcceptSuggestion token={token} at={booking.suggested_at} label={formatSlot(booking.suggested_at)} />}
          {booking?.status !== "accepted" && <RequestForm token={token} />}
        </div>
      </Card>
      {business && <p className="text-center text-xs text-faint">Sent by {business.name}{business.twilio_number ? `, ${formatPhone(business.twilio_number)}` : ""}. Powered by MissedMate. <a href="/privacy" className="underline">Privacy</a></p>}
    </main>
  );
}
