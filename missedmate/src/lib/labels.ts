import type { Tone } from "@/components/ui/badge";
import type { BookingStatus, LeadStatus, Urgency } from "@/lib/domain/types";

export const STATUS_TONE: Record<LeadStatus, Tone> = { new: "accent", contacted: "neutral", qualified: "accent", quoted: "warn", booked: "good", completed: "good", lost: "neutral" };
export const URGENCY_TONE: Record<Urgency, Tone> = { unknown: "neutral", low: "neutral", normal: "neutral", high: "warn", emergency: "bad" };
export const SOURCE_LABEL = { missed_call: "Missed call", sms: "Text", manual: "Added by hand", web: "Web" } as const;
export const BOOKING_LABEL: Record<BookingStatus, [string, Tone]> = {
  requested: ["Requested, not confirmed", "warn"],
  time_suggested: ["New time suggested", "accent"],
  customer_agreed: ["Customer agreed, confirm it", "warn"],
  accepted: ["Accepted", "good"],
  declined: ["Declined", "neutral"],
  cancelled: ["Cancelled", "neutral"],
};
