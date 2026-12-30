import { CheckCircle2, CircleDashed } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page";
import { BusinessForm, ClaimNumber, HoursForm, InviteForm, PhoneForm, RemoveMember } from "@/components/app/settings-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { formatPhone } from "@/lib/domain/uk";
import { canManage, requireContext } from "@/lib/server/context";
import { has } from "@/lib/server/env";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireContext();
  const locked = !canManage(ctx.role);
  const members = await ctx.db.select("business_members", { where: { business_id: ctx.business.id }, order: { by: "created_at", asc: true } });
  const profiles = await ctx.db.select("profiles", { where: { id: members.map((m) => m.user_id) } });
  const number = ctx.business.twilio_number;
  const connections = [
    ["Database and sign-in", has.server()], ["Text messages and calls (Twilio)", has.twilio()], ["AI receptionist", has.ai()], ["Card payments (Stripe)", has.stripe()],
  ] as const;

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card><CardHeader title="Business" /><BusinessForm business={ctx.business} locked={locked} /></Card>
          <Card><CardHeader title="Opening hours" /><HoursForm settings={ctx.settings} locked={locked} /></Card>
        </div>
        <div className="space-y-6">
          <Card id="phone">
            <CardHeader title="Phone" />
            <div className="border-b border-line p-5 text-sm">
              {number ? (
                <>
                  <p className="text-muted">Your MissedMate number</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">{formatPhone(number)}</p>
                  {ctx.settings.call_mode === "forwarded" ? (
                    <div className="mt-3 space-y-1 text-muted">
                      <p>On most UK mobile networks, dial these on your business phone to divert unanswered calls:</p>
                      {[["When you don't answer", "61"], ["When you're busy", "67"], ["When you have no signal", "62"]].map(([label, code]) => (
                        <p key={code} className="flex justify-between gap-3"><span>{label}</span><code className="font-mono text-fg">**{code}*{number}#</code></p>
                      ))}
                      <p>Dial <code className="font-mono text-fg">##002#</code> to remove all diverts. Ask your network whether diverted calls cost extra.</p>
                    </div>
                  ) : (
                    <p className="mt-3 text-muted">Put this number on your van, website and adverts. It rings {formatPhone(ctx.business.phone)}.</p>
                  )}
                </>
              ) : (
                <>
                  <p className="mb-3 text-muted">Get a number for customers to call and text.</p>
                  <ClaimNumber />
                </>
              )}
            </div>
            <PhoneForm settings={ctx.settings} locked={locked} />
          </Card>
          <Card>
            <CardHeader title="Team" />
            <ul className="divide-y divide-line">
              {members.map((m) => {
                const who = profiles.find((p) => p.id === m.user_id);
                const name = who?.full_name || who?.email || "Team member";
                return (
                  <li key={m.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <span className="min-w-0"><span className="block truncate font-medium">{name}</span><span className="block truncate text-xs text-faint">{who?.email}</span></span>
                    <span className="flex items-center gap-2"><Badge>{m.role}</Badge>{ctx.role === "owner" && m.role !== "owner" && <RemoveMember id={m.id} name={name} />}</span>
                  </li>
                );
              })}
            </ul>
            {!locked && <InviteForm />}
          </Card>
          <Card id="connections">
            <CardHeader title="Connections" description="Set by whoever runs this MissedMate server. See the README." />
            <ul className="divide-y divide-line text-sm">
              {connections.map(([label, ok]) => (
                <li key={label} className="flex items-center justify-between gap-3 px-5 py-3">
                  {label}
                  <span className={`flex items-center gap-1.5 ${ok ? "text-good" : "text-warn"}`}>
                    {ok ? <CheckCircle2 aria-hidden className="size-4" /> : <CircleDashed aria-hidden className="size-4" />}{ok ? "Keys added" : "Not set up"}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
