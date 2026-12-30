import type Stripe from "stripe";
import { DuplicateError } from "@/lib/data/db";
import { stripeClient, syncSubscription } from "@/lib/server/billing";
import { liveDeps } from "@/lib/server/context";
import { env, has } from "@/lib/server/env";

export async function POST(request: Request) {
  const stripe = stripeClient();
  if (!stripe || !env.stripeWebhookSecret() || !has.server()) return new Response("Billing is not configured", { status: 503 });
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), request.headers.get("stripe-signature") ?? "", env.stripeWebhookSecret());
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }
  const { db } = liveDeps();
  try {
    await db.insert("webhook_events", { provider: "stripe", event_id: event.id });
  } catch (e) {
    if (e instanceof DuplicateError) return Response.json({ duplicate: true });
    throw e;
  }
  try {
    if (event.type === "checkout.session.completed") {
      const s = event.data.object;
      if (s.mode === "subscription" && s.subscription) await syncSubscription(stripe, db, String(s.subscription));
    } else if (event.type.startsWith("customer.subscription.")) {
      await syncSubscription(stripe, db, (event.data.object as Stripe.Subscription).id);
    } else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
      const sub = event.data.object.parent?.subscription_details?.subscription;
      if (sub) await syncSubscription(stripe, db, typeof sub === "string" ? sub : sub.id);
    }
  } catch (e) {
    console.error("stripe webhook failed", e instanceof Error ? e.message : e);
    await db.remove("webhook_events", { provider: "stripe", event_id: event.id }); // let Stripe retry
    return new Response("Temporary error", { status: 500 });
  }
  return Response.json({ received: true });
}
