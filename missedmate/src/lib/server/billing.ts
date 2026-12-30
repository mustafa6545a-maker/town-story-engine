import "server-only";
import Stripe from "stripe";
import { one, type Db } from "@/lib/data/db";
import { PLANS } from "@/lib/domain/plans";
import type { PlanId, Subscription } from "@/lib/domain/types";
import { env, has } from "./env";

export const stripeClient = () => (has.stripe() ? new Stripe(env.stripeKey()) : null);

export const planForPrice = (price: string): PlanId | null => (Object.keys(PLANS) as PlanId[]).find((p) => env.stripePrice(p) === price) ?? null;

/**
 * Copy a subscription from Stripe into our table. Always fetches the current state,
 * so webhooks arriving late or out of order cannot move a business backwards.
 */
export async function syncSubscription(stripe: Stripe, db: Db, subscriptionId: string) {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const row =
    (sub.metadata.business_id ? await one(db, "subscriptions", { business_id: sub.metadata.business_id }) : null) ??
    (await one(db, "subscriptions", { stripe_customer_id: customer }));
  if (!row) return;
  // An old, ended subscription must not overwrite the one now in use.
  const ended = ["canceled", "incomplete_expired"].includes(sub.status);
  if (ended && row.stripe_subscription_id && row.stripe_subscription_id !== sub.id) return;
  const item = sub.items.data[0];
  const patch: Partial<Subscription> = {
    status: sub.status, stripe_customer_id: customer, stripe_subscription_id: sub.id,
    cancel_at_period_end: sub.cancel_at_period_end || !!sub.cancel_at,
    current_period_end: item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
    trial_ends_at: null,
  };
  const plan = item ? planForPrice(item.price.id) : null;
  if (plan) patch.plan = plan;
  await db.update("subscriptions", { id: row.id }, patch);
}
