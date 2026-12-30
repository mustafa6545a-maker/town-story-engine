import type { PlanId, Subscription } from "./types";

export type Plan = { id: PlanId; name: string; priceGbp: number; smsPerMonth: number; members: number; ai: boolean; followUps: boolean; blurb: string; features: string[] };

export const PLANS: Record<PlanId, Plan> = {
  starter: {
    id: "starter", name: "Starter", priceGbp: 19, smsPerMonth: 200, members: 1, ai: false, followUps: false,
    blurb: "For sole traders who want every missed call answered by text.",
    features: ["Automatic missed-call texts", "Lead management and notes", "Two-way text inbox", "Photo and booking request links", "200 outgoing texts a month", "1 user"],
  },
  professional: {
    id: "professional", name: "Professional", priceGbp: 49, smsPerMonth: 1000, members: 3, ai: true, followUps: true,
    blurb: "Adds the AI receptionist and automatic follow-ups.",
    features: ["Everything in Starter", "AI receptionist", "Customer follow-ups", "1,000 outgoing texts a month", "Up to 3 users"],
  },
  business: {
    id: "business", name: "Business", priceGbp: 99, smsPerMonth: 3000, members: 10, ai: true, followUps: true,
    blurb: "For busy teams with more calls and more people.",
    features: ["Everything in Professional", "3,000 outgoing texts a month", "Up to 10 users"],
  },
};

export const TRIAL_DAYS = 14;
export const TRIAL_SMS_LIMIT = 50;

export type Entitlements = { active: boolean; trial: boolean; plan: Plan; smsLimit: number; ai: boolean; followUps: boolean; members: number };

export function entitlements(sub: Subscription | null, now = Date.now()): Entitlements {
  const plan = PLANS[sub?.plan ?? "starter"];
  const trial = !!sub && !sub.stripe_subscription_id && sub.status === "trialing";
  const active = !sub ? false
    : trial ? !!sub.trial_ends_at && new Date(sub.trial_ends_at).getTime() > now
    : ["active", "trialing", "past_due"].includes(sub.status);
  return { active, trial, plan, smsLimit: active ? (trial ? TRIAL_SMS_LIMIT : plan.smsPerMonth) : 0, ai: active && plan.ai, followUps: active && plan.followUps, members: plan.members };
}
