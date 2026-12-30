import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page";
import { FollowUpForm, MessagesForm, ReceptionistForm } from "@/components/app/settings-forms";
import { SetupNotice } from "@/components/app/setup-notice";
import { Card, CardHeader } from "@/components/ui/card";
import { entitlements } from "@/lib/domain/plans";
import { canManage, requireContext } from "@/lib/server/context";
import { has } from "@/lib/server/env";

export const metadata: Metadata = { title: "AI Receptionist" };

const RULES = ["Never gives or estimates a price", "Never confirms a booking or says when you'll arrive", "Sends gas and 999 safety advice for emergencies", "Stops immediately when a customer replies STOP", "Stays quiet in any conversation you've taken over"];

export default async function Receptionist() {
  const ctx = await requireContext();
  const locked = !canManage(ctx.role);
  const ent = entitlements(ctx.subscription);
  return (
    <>
      <PageHeader title="AI Receptionist" description="Choose how your missed callers are answered." />
      {ctx.demo ? (
        <p className="card mb-6 p-4 text-sm text-muted">In the demo, replies come from a simple script, not the AI. Try it from <Link className="underline" href="/app/conversations">Conversations</Link>.</p>
      ) : !has.ai() ? (
        <SetupNotice title="The AI receptionist is not connected" className="mb-6"><p>Add <code>ANTHROPIC_API_KEY</code> to the server settings. Until then, missed-call texts still send and replies wait for you.</p></SetupNotice>
      ) : !ent.ai ? (
        <p role="note" className="card mb-6 p-4 text-sm">The AI receptionist is part of the Professional and Business plans. <Link className="text-accent underline" href="/app/billing">Change plan</Link></p>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card><CardHeader title="Assistant" /><ReceptionistForm settings={ctx.settings} locked={locked} /></Card>
          <Card>
            <CardHeader title="Built-in rules" description="These always apply and can't be switched off." />
            <ul className="space-y-2 p-5 text-sm">
              {RULES.map((r) => <li key={r} className="flex gap-2"><ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-good" />{r}</li>)}
            </ul>
          </Card>
        </div>
        <div className="space-y-6">
          <Card><CardHeader title="Missed-call texts" /><MessagesForm settings={ctx.settings} locked={locked} /></Card>
          <Card id="follow-ups">
            <CardHeader title="Follow-ups" description={ent.followUps ? undefined : "Customer follow-ups need the Professional plan. Reminders to you work on every plan."} />
            <FollowUpForm settings={ctx.settings} locked={locked} />
          </Card>
        </div>
      </div>
    </>
  );
}
