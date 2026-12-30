import type { Db } from "@/lib/data/db";

export type SmsResult = { ok: true; sid: string } | { ok: false; error: string; retryable: boolean };
export interface SmsProvider {
  send(msg: { from: string; to: string; body: string }): Promise<SmsResult>;
}

export type ReceptionistInput = {
  business: { name: string; category: string; questions: string[] };
  style: string; instructions: string; serviceArea: string; emergencyAvailable: boolean; emergencyInstructions: string;
  known: { customer_name: string | null; postcode: string | null; service: string | null; job_description: string | null; urgency: string };
  history: { from: "customer" | "business"; text: string }[];
  photosAllowed: boolean; now: Date;
};
export type ReceptionistOutput = {
  reply: string; customer_name: string | null; postcode: string | null; email: string | null; service: string | null;
  job_description: string | null; urgency: "unknown" | "low" | "normal" | "high" | "emergency";
  preferred_time: string | null; ask_for_photos: boolean; needs_human: boolean; summary: string;
};
export interface AiProvider {
  respond(input: ReceptionistInput): Promise<ReceptionistOutput>;
}

export type Deps = {
  db: Db;
  sms: SmsProvider | null;
  ai: AiProvider | null;
  appUrl: string;
  now: () => Date;
};
