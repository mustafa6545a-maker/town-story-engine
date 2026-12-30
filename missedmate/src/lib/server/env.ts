import "server-only";

const v = (name: string) => process.env[name]?.trim() || "";

export const env = {
  appUrl: () => (v("NEXT_PUBLIC_APP_URL") || "http://localhost:3000").replace(/\/$/, ""),
  supabaseUrl: () => v("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => v("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  serviceKey: () => v("SUPABASE_SERVICE_ROLE_KEY"),
  twilioSid: () => v("TWILIO_ACCOUNT_SID"),
  twilioToken: () => v("TWILIO_AUTH_TOKEN"),
  anthropicKey: () => v("ANTHROPIC_API_KEY"),
  anthropicModel: () => v("ANTHROPIC_MODEL") || "claude-opus-5-6",
  stripeKey: () => v("STRIPE_SECRET_KEY"),
  stripeWebhookSecret: () => v("STRIPE_WEBHOOK_SECRET"),
  stripePrice: (plan: string) => v(`STRIPE_PRICE_${plan.toUpperCase()}`),
  stripeAllowLive: () => v("STRIPE_ALLOW_LIVE") === "true",
  cronSecret: () => v("CRON_SECRET"),
};

export const has = {
  supabase: () => !!(env.supabaseUrl() && env.supabaseAnonKey()),
  server: () => !!(env.supabaseUrl() && env.supabaseAnonKey() && env.serviceKey()),
  twilio: () => !!(env.twilioSid() && env.twilioToken()),
  ai: () => !!env.anthropicKey(),
  stripe: () => !!env.stripeKey() && (env.stripeKey().startsWith("sk_test_") || env.stripeKey().startsWith("rk_test_") || env.stripeAllowLive()),
};
