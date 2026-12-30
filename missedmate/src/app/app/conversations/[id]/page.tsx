import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Composer, ModeControls } from "@/components/app/composer";
import { ConversationList } from "@/components/app/conversation-list";
import { AutoRefresh } from "@/components/app/refresh";
import { SetupNotice } from "@/components/app/setup-notice";
import { Thread } from "@/components/app/thread";
import { Card } from "@/components/ui/card";
import { one } from "@/lib/data/db";
import { formatPhone } from "@/lib/domain/uk";
import { requireContext } from "@/lib/server/context";
import { has } from "@/lib/server/env";

export const metadata: Metadata = { title: "Conversation" };

export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireContext();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const convo = await one(ctx.db, "conversations", { id, business_id: ctx.business.id });
  if (!convo) notFound();
  const [lead, messages, contact] = await Promise.all([
    one(ctx.db, "leads", { id: convo.lead_id, business_id: ctx.business.id }),
    ctx.db.select("messages", { where: { conversation_id: convo.id, business_id: ctx.business.id }, order: { by: "created_at", asc: true } }),
    one(ctx.db, "contacts", { business_id: ctx.business.id, phone: convo.phone }),
  ]);

  return (
    <>
      <AutoRefresh />
      <Link href="/app/conversations" className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm text-muted hover:text-fg lg:hidden"><ArrowLeft aria-hidden className="size-4" />Conversations</Link>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[18rem_1fr]">
        <Card className="hidden max-h-[calc(100dvh-8rem)] overflow-y-auto lg:block"><ConversationList ctx={ctx} active={convo.id} /></Card>
        <Card className="min-w-0 overflow-hidden">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
            <div>
              <h1 className="text-sm font-semibold"><Link href={`/app/leads/${convo.lead_id}`} className="hover:underline">{lead?.customer_name ?? formatPhone(convo.phone)}</Link></h1>
              <p className="text-xs text-muted">{formatPhone(convo.phone)} · {convo.mode === "ai" ? "Assistant is answering" : "You're handling this"}</p>
            </div>
            {!contact?.opted_out_at && <ModeControls id={convo.id} mode={convo.mode} attention={convo.needs_attention} />}
          </header>
          <div className="flex max-h-[55dvh] min-h-48 flex-col-reverse overflow-y-auto p-4">
            {messages.length ? <Thread messages={messages} demo={ctx.demo} /> : <p className="m-auto text-sm text-muted">No messages yet.</p>}
          </div>
          {contact?.opted_out_at ? (
            <p role="note" className="border-t border-line p-4 text-sm text-warn">This customer replied STOP. You can&apos;t text them. You can still phone them about their enquiry.</p>
          ) : (
            <>
              {!ctx.demo && !has.twilio() && <SetupNotice title="Text messaging is not connected" className="mx-4 mb-4"><p>Add Twilio keys to send and receive texts.</p></SetupNotice>}
              <Composer id={convo.id} demo={ctx.demo} />
            </>
          )}
        </Card>
      </div>
    </>
  );
}
