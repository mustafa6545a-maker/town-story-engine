export const LEAD_STATUSES = ["new", "contacted", "qualified", "quoted", "booked", "completed", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const URGENCIES = ["unknown", "low", "normal", "high", "emergency"] as const;
export type Urgency = (typeof URGENCIES)[number];
export type LeadSource = "missed_call" | "sms" | "manual" | "web";
export type Role = "owner" | "admin" | "member";
export type PlanId = "starter" | "professional" | "business";
export type BookingStatus = "requested" | "accepted" | "declined" | "time_suggested" | "customer_agreed" | "cancelled";
export type FollowUpType = "no_reply" | "owner_reminder" | "quote";
export type ResponseStyle = "friendly" | "professional" | "concise";

export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type DayHours = { closed: boolean; open: string; close: string };
export type OpeningHours = Record<DayKey, DayHours>;

type Base = { id: string; created_at: string };
type Owned = Base & { business_id: string };

export type Profile = Base & { full_name: string; email: string };
export type Business = Base & {
  name: string; owner_name: string; email: string; phone: string; category: string; postcode: string;
  twilio_number: string | null;
};
export type Member = Owned & { user_id: string; role: Role };
export type Invite = Owned & { email: string; role: "admin" | "member"; token: string; expires_at: string; accepted_at: string | null };
export type Settings = Owned & {
  auto_reply_enabled: boolean; call_mode: "ring_first" | "forwarded"; ring_seconds: number; call_screening: boolean;
  opening_hours: OpeningHours; send_outside_hours: boolean; cooldown_minutes: number;
  missed_call_message: string; out_of_hours_message: string;
  emergency_available: boolean; emergency_instructions: string; response_style: ResponseStyle;
  ai_enabled: boolean; ai_instructions: string; service_area: string; owner_alerts_sms: boolean;
  no_reply_follow_up: boolean; no_reply_hours: number; owner_reminder: boolean; owner_reminder_hours: number;
  quote_follow_up: boolean; quote_follow_up_days: number;
};
export type Subscription = Owned & {
  plan: PlanId; status: string; trial_ends_at: string | null; current_period_end: string | null;
  cancel_at_period_end: boolean; stripe_customer_id: string | null; stripe_subscription_id: string | null;
};
export type Contact = Owned & { phone: string; opted_out_at: string | null; last_auto_reply_at: string | null };
export type Lead = Owned & {
  customer_name: string | null; phone: string; email: string | null; postcode: string | null; service: string | null;
  job_description: string | null; source: LeadSource; urgency: Urgency; status: LeadStatus;
  estimated_value_pence: number | null; ai_summary: string | null; quoted_at: string | null;
  last_contact_at: string | null; updated_at: string;
};
export type LeadNote = Owned & { lead_id: string; author_id: string | null; body: string };
export type Conversation = Owned & {
  lead_id: string; phone: string; mode: "ai" | "human"; needs_attention: boolean; ai_turns: number; last_message_at: string;
};
export type Message = Owned & {
  conversation_id: string; direction: "inbound" | "outbound"; author: "customer" | "ai" | "owner" | "system";
  kind: "missed_call" | "reply" | "follow_up" | "booking" | "opt_out"; body: string;
  status: "received" | "queued" | "sent" | "delivered" | "failed"; twilio_sid: string | null;
  dedupe_key: string | null; error: string | null; attempts: number; next_retry_at: string | null;
};
export type Call = Owned & {
  twilio_call_sid: string; from_number: string | null; status: "ringing" | "answered" | "missed";
  dial_status: string | null; accepted: boolean; lead_id: string | null; auto_reply: string | null;
  duration_seconds: number | null;
};
export type FollowUp = Owned & {
  lead_id: string; type: FollowUpType; due_at: string;
  status: "pending" | "sent" | "cancelled" | "skipped" | "failed" | "done"; note: string | null; processed_at: string | null;
};
export type Booking = Owned & {
  lead_id: string; requested_at: string; suggested_at: string | null; status: BookingStatus; notes: string | null; updated_at: string;
};
export type LeadPhoto = Owned & { lead_id: string; storage_path: string; content_type: string; size_bytes: number };
export type CustomerLink = Owned & { lead_id: string; token_hash: string; expires_at: string };
export type Activity = Owned & { lead_id: string | null; type: string; summary: string };
export type PoolNumber = Base & { number: string; business_id: string | null };
export type WebhookEvent = Base & { provider: string; event_id: string };

export type Tables = {
  profiles: Profile; businesses: Business; business_members: Member; business_invites: Invite;
  business_settings: Settings; subscriptions: Subscription; contacts: Contact; leads: Lead; lead_notes: LeadNote;
  conversations: Conversation; messages: Message; calls: Call; follow_ups: FollowUp; bookings: Booking;
  lead_photos: LeadPhoto; customer_links: CustomerLink; activity_logs: Activity; phone_numbers: PoolNumber;
  webhook_events: WebhookEvent;
};
