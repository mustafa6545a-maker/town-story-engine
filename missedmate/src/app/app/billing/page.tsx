import { Check, Receipt } from "lucide-react";
import type { Metadata } from "next";
import { Checkout, Portal } from "@/components/app/billing-actions";
import { PageHeader } from "@/components/app/page";
import { AutoRefresh } from "@/components/app/refresh";
import { SetupNotice } from "@/components/app/setup-notice";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { entitlements, PLANS } from "@/lib/domain/plans";
import { formatDate } from "@/lib/domain/time";
import { formatGBP } from "@/lib/domain/uk";
import { stripeClient } from "@/lib/server/billing";
import { requireContext } from "@/lib/server/context";
import { env } from "@/lib/server/env";
import { monthStart } from "@/lib/services/messaging";

export const metadata: Metadata = { title: "Billing" };

async function invoices(customer: string | null | undefined) {
  const stripe = stripeClient();
  if (!stripe || !customer) return { list: [], error: false };
  try {
    return { list: (await stripe.invoices.list({ customer, limit: 12 })).data, error: false };
  } catch (e) {
    console.error("invoice list failed", e instanceof Error ? e.message : e);
    return { list: [], error: true };
  }
}

export default async function Billing({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const { checkout } = await searchParams;
  const ctx = await requireContext();
  const sub = ctx.subscription;
  const ent = entitlements(sub);
  const used = await ctx.db.count("messages", { where: { business_id: ctx.business.id, direction: "outbound", status: ["queued", "sent", "delivered"], created_at: { gte: monthStart(new Date()) } } });
  const ready = !!stripeClient() && Object.keys(PLANS).every((p) => env.stripePrice(p));
  const subscribed = !!sub?.stripe_subscription_id && !["canceled", "incomplete_expired"].includes(sub.status);
  const owner = ctx.role === "owner";
  const history = owner && !ctx.demo ? await invoices(sub?.stripe_customer_id) : { list: [], error: false };

  return (
    <>
      <PageHeader title="Billing" />
      {checkout === "success" && (
        <p role="status" className="card mb-6 border-good/30 p-4 text-sm text-good">
          {subscribed ? "Your subscription is active. Thank you." : "Payment received. Waiting for Stripe to confirm it…"}
          {!subscribed && <AutoRefresh seconds={3} />}
        </p>
      )}
      {checkout === "cancelled" && <p role="status" className="card mb-6 p-4 text-sm text-muted">Checkout cancelled. You have not been charged.</p>}
      {!ctx.demo && !ready && (
        <SetupNotice title="Card payments are not connected" className="mb-6">
          <p>Add <code>STRIPE_SECRET_KEY</code> (a test key), <code>STRIPE_WEBHOOK_SECRET</code> and the three <code>STRIPE_PRICE_…</code> ids, then point a Stripe webhook at <code>/api/stripe/webhook</code>. Steps are in the README.</p>
        </SetupNotice>
      )}

      <Card className="mb-6">
        <div className="grid gap-6 p-5 sm:grid-cols-2">
          <div>
            <p className="text-sm text-muted">Current plan</p>
            <p className="mt-1 flex items-center gap-2 text-xl font-semibold">{ent.trial ? "Free trial" : ent.plan.name}
              <Badge tone={ent.active ? "good" : "bad"}>{ent.active ? (sub?.status === "past_due" ? "Payment overdue" : "Active") : "Inactive"}</Badge></p>
            <p className="mt-1 text-sm text-muted">
              {ent.trial && sub?.trial_ends_at ? `${ent.active ? "Ends" : "Ended"} ${formatDate(sub.trial_ends_at)}`
                : sub?.current_period_end ? `${sub.cancel_at_period_end ? "Cancels" : "Renews"} on ${formatDate(sub.current_period_end)}` : ""}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted">Texts sent this month</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{used} <span className="text-sm font-normal text-muted">of {ent.smsLimit}</span></p>
            <div role="progressbar" aria-label="Text allowance used" aria-valuemin={0} aria-valuemax={ent.smsLimit} aria-valuenow={used} className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full bg-accent" style={{ width: `${Math.min(100, ent.smsLimit ? (used / ent.smsLimit) * 100 : 0)}%` }} />
            </div>
          </div>
        </div>
        {subscribed && owner && !ctx.demo && <div className="border-t border-line p-5"><Portal /></div>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {Object.values(PLANS).map((p) => {
          const current = !ent.trial && ent.active && sub?.plan === p.id;
          return (
            <article key={p.id} className={`card flex flex-col p-5 ${current ? "border-accent" : ""}`}>
              <h2 className="flex items-center justify-between font-semibold">{p.name}{current && <Badge tone="accent">Current</Badge>}</h2>
              <p className="mt-2"><span className="text-2xl font-semibold">£{p.priceGbp}</span><span className="text-sm text-muted"> / month</span></p>
              <ul className="my-5 flex-1 space-y-2 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />{f}</li>)}</ul>
              {ctx.demo ? <p className="text-xs text-faint">Payments are turned off in the demo.</p>
                : !owner ? <p className="text-xs text-faint">Only the owner can change the plan.</p>
                : !subscribed && ready ? <Checkout plan={p.id} label={`Choose ${p.name}`} primary={p.id === "professional"} />
                : null}
            </article>
          );
        })}
      </div>

      {owner && !ctx.demo && (
        <Card className="mt-6">
          <CardHeader title="Billing history" />
          {history.error ? <p role="alert" className="p-5 text-sm text-bad">We couldn&apos;t load your invoices from Stripe. Try again shortly.</p>
            : history.list.length ? (
              <ul className="divide-y divide-line text-sm">
                {history.list.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <span>{formatDate(new Date(i.created * 1000).toISOString())}</span>
                    <span className="tabular-nums">{formatGBP(i.total)}</span>
                    <Badge tone={i.status === "paid" ? "good" : "warn"}>{i.status ?? "draft"}</Badge>
                    {i.hosted_invoice_url && <a className="text-accent hover:underline" href={i.hosted_invoice_url} target="_blank" rel="noreferrer">View</a>}
                  </li>
                ))}
              </ul>
            ) : <Empty icon={Receipt} title="No invoices yet" />}
        </Card>
      )}
    </>
  );
}
