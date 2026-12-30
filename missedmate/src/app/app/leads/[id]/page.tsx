import { ArrowLeft, Camera, MessagesSquare, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addNote, updateLead } from "@/app/actions/leads";
import { DeleteLead, MessageButton, StatusSelect } from "@/components/app/lead-actions";
import { LeadForm } from "@/components/app/lead-form";
import { PhotoViewer } from "@/components/app/photo-viewer";
import { Thread } from "@/components/app/thread";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Textarea } from "@/components/ui/fields";
import { one } from "@/lib/data/db";
import { formatDateTime, formatSlot } from "@/lib/domain/time";
import { formatPhone } from "@/lib/domain/uk";
import { BOOKING_LABEL, SOURCE_LABEL, URGENCY_TONE } from "@/lib/labels";
import { canManage, requireContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Lead" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireContext();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const where = { business_id: ctx.business.id, lead_id: id };
  const lead = await one(ctx.db, "leads", { id, business_id: ctx.business.id });
  if (!lead) notFound();
  const [convo, notes, photos, bookings, followUps] = await Promise.all([
    one(ctx.db, "conversations", { business_id: ctx.business.id, phone: lead.phone }),
    ctx.db.select("lead_notes", { where, order: { by: "created_at" } }),
    ctx.db.select("lead_photos", { where, order: { by: "created_at", asc: true } }),
    ctx.db.select("bookings", { where, order: { by: "created_at" } }),
    ctx.db.select("follow_ups", { where, order: { by: "due_at", asc: true } }),
  ]);
  const messages = convo ? await ctx.db.select("messages", { where: { conversation_id: convo.id, business_id: ctx.business.id }, order: { by: "created_at", asc: true } }) : [];

  return (
    <>
      <Link href="/app/leads" className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft aria-hidden className="size-4" />Leads</Link>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">{lead.customer_name ?? formatPhone(lead.phone)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            {lead.urgency !== "unknown" && <Badge tone={URGENCY_TONE[lead.urgency]}>{lead.urgency} urgency</Badge>}
            <span>{SOURCE_LABEL[lead.source]}</span>
            <span>Created {formatDateTime(lead.created_at)}</span>
            {lead.last_contact_at && <span>Last contact {formatDateTime(lead.last_contact_at)}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Button asChild><a href={`tel:${lead.phone}`}><Phone aria-hidden />Call</a></Button>
          <MessageButton leadId={lead.id} />
          <StatusSelect leadId={lead.id} status={lead.status} />
        </div>
      </header>

      {lead.ai_summary && (
        <Card className="mb-6 p-5">
          <h2 className="text-sm font-semibold">Enquiry summary</h2>
          <p className="mt-1 text-sm text-muted">{lead.ai_summary}</p>
        </Card>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <Card><CardHeader title="Details" /><LeadForm action={updateLead} lead={lead} submit="Save changes" /></Card>
          <Card>
            <CardHeader title="Conversation" action={convo && <Button asChild variant="ghost" size="sm"><Link href={`/app/conversations/${convo.id}`}>Open</Link></Button>} />
            {messages.length ? <div className="max-h-[32rem] overflow-y-auto p-5"><Thread messages={messages} demo={ctx.demo} /></div>
              : <Empty icon={MessagesSquare} title="No messages yet" />}
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Internal notes" description="Customers never see these." />
            <div className="space-y-4 p-5">
              {notes.map((n) => (
                <div key={n.id} className="rounded-md border border-line bg-bg p-3 text-sm">
                  <p className="whitespace-pre-wrap break-words">{n.body}</p>
                  <time className="mt-1 block text-xs text-faint">{formatDateTime(n.created_at)}</time>
                </div>
              ))}
              <ActionForm action={addNote} resetOnSuccess className="space-y-3">
                <input type="hidden" name="lead_id" value={lead.id} />
                <Textarea label="New note" name="body" maxLength={4000} />
                <SubmitButton size="sm" variant="secondary" pendingLabel="Adding…">Add note</SubmitButton>
              </ActionForm>
            </div>
          </Card>
          <Card>
            <CardHeader title="Photos" />
            {photos.length ? <PhotoViewer ids={photos.map((p) => p.id)} />
              : <Empty icon={Camera} title="No photos">Photos the customer uploads through their private link appear here.</Empty>}
          </Card>
          {(bookings.length > 0 || followUps.length > 0) && (
            <Card>
              <CardHeader title="Bookings and follow-ups" />
              <ul className="divide-y divide-line text-sm">
                {bookings.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <Link href="/app/bookings" className="hover:underline">{formatSlot(b.requested_at)}</Link>
                    <Badge tone={BOOKING_LABEL[b.status][1]}>{BOOKING_LABEL[b.status][0]}</Badge>
                  </li>
                ))}
                {followUps.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <span>{{ no_reply: "No-reply follow-up", owner_reminder: "Reminder to you", quote: "Quote follow-up" }[f.type]}
                      <span className="block text-xs text-faint">{f.status === "pending" ? `Due ${formatDateTime(f.due_at)}` : f.note ?? ""}</span></span>
                    <Badge>{f.status}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {canManage(ctx.role) && <DeleteLead leadId={lead.id} />}
        </div>
      </div>
    </>
  );
}
