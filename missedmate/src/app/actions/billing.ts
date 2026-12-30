"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/lib/form";
import { stripeClient } from "@/lib/server/billing";
import { requireContext } from "@/lib/server/context";
import { env } from "@/lib/server/env";

const NOT_READY: ActionState = { ok: false, message: "Card payments are not connected yet. See the setup steps on this page." };

export async function startCheckout(_: ActionState, form: FormData): Promise<ActionState> {
  const plan = z.enum(["starter", "professional", "business"]).safeParse(form.get("plan"));
  if (!plan.success) return { ok: false, message: "Choose a plan." };
  const ctx = await requireContext();
  if (ctx.demo) return { ok: false, message: "Payments are turned off in the demo." };
  if (ctx.role !== "owner") return { ok: false, message: "Only the owner can manage billing." };
  const stripe = stripeClient();
  const price = env.stripePrice(plan.data);
  if (!stripe || !price) return NOT_READY;
  const sub = ctx.subscription;
  // A second subscription would bill twice; changes to a live one go through the portal.
  if (sub?.stripe_subscription_id && !["canceled", "incomplete_expired"].includes(sub.status)) {
    return { ok: false, message: "You already have a subscription. Use “Manage billing” to change plan." };
  }
  let url: string | null;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      ...(sub?.stripe_customer_id ? { customer: sub.stripe_customer_id } : { customer_email: ctx.business.email }),
      client_reference_id: ctx.business.id,
      metadata: { business_id: ctx.business.id },
      subscription_data: { metadata: { business_id: ctx.business.id } },
      success_url: `${env.appUrl()}/app/billing?checkout=success`,
      cancel_url: `${env.appUrl()}/app/billing?checkout=cancelled`,
    });
    url = session.url;
  } catch (e) {
    console.error("checkout failed", e instanceof Error ? e.message : e);
    return { ok: false, message: "Stripe couldn't start checkout. Check your price settings and try again." };
  }
  if (!url) return NOT_READY;
  redirect(url);
}

export async function openPortal(_: ActionState): Promise<ActionState> {
  const ctx = await requireContext();
  if (ctx.demo) return { ok: false, message: "Payments are turned off in the demo." };
  if (ctx.role !== "owner") return { ok: false, message: "Only the owner can manage billing." };
  const stripe = stripeClient();
  const customer = ctx.subscription?.stripe_customer_id;
  if (!stripe || !customer) return { ok: false, message: "There is no billing account yet. Choose a plan first." };
  let url: string;
  try {
    url = (await stripe.billingPortal.sessions.create({ customer, return_url: `${env.appUrl()}/app/billing` })).url;
  } catch (e) {
    console.error("portal failed", e instanceof Error ? e.message : e);
    return { ok: false, message: "Stripe couldn't open the billing portal. Enable it in your Stripe settings." };
  }
  redirect(url);
}
