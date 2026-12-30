/** Pure decision rules. Everything that must be right every time lives here and is unit tested. */

export function isMissedCall(input: { screening: boolean; accepted: boolean; dialStatus: string | null; bridged?: string | null }): boolean {
  if (input.accepted) return false;
  // With screening on, only a person pressing a key counts as answered (voicemail cannot).
  if (input.screening) return true;
  return !(input.dialStatus === "completed" && input.bridged !== "false");
}

const STOP = ["stop", "stopall", "stop all", "unsubscribe", "cancel", "end", "quit", "opt out", "optout"];
const START = ["start", "unstop"];
export function optCommand(body: string): "stop" | "start" | null {
  const s = body.trim().toLowerCase().replace(/[.!]+$/, "");
  if (STOP.includes(s)) return "stop";
  if (START.includes(s)) return "start";
  return null;
}

export const OPT_OUT_FOOTER = "Reply STOP to opt out.";

const GAS = /\b(smell(s|ing)? (of )?gas|gas (leak|smell)|leaking gas|carbon monoxide|co alarm)\b/i;
const EMERGENCY = /\b(emergency|flood(ed|ing)?|burst( pipe)?|sparking|sparks|on fire|smoke|burning smell|electric shock|water (is )?(pouring|coming through)|ceiling (is )?(collapsing|collapsed|coming down))\b/i;

export function detectEmergency(text: string): "gas" | "urgent" | null {
  if (GAS.test(text)) return "gas";
  return EMERGENCY.test(text) ? "urgent" : null;
}

export function emergencyReply(kind: "gas" | "urgent", business: string, instructions: string): string {
  const safety = kind === "gas"
    ? "If you can smell gas or a CO alarm is sounding, leave the property, do not use switches or flames, and call the National Gas Emergency line on 0800 111 999 now."
    : "If anyone is in danger, call 999.";
  const own = instructions.trim() || `${business} has been told this is urgent. We can't promise an attendance time by text.`;
  return `${safety} ${own}`;
}

/** Things an automated reply must never say: prices, confirmed bookings, arrival promises, guarantees. */
const FORBIDDEN = [
  /£\s?\d|\b\d+\s?(pounds|quid|gbp)\b/i,
  /\b(booking|appointment|visit|slot) (is |has been |now )?(confirmed|booked|arranged|scheduled)\b/i,
  /\b(i('| ha)ve|we('| ha)ve) (booked|confirmed|scheduled|arranged)\b/i,
  /\byou('re| are) (booked|all set|confirmed)\b/i,
  /\b(will|'ll) (be (there|with you|round)|arrive|attend|come (round|out|over))\b/i,
  /\b(on (our|their|the|his|her) way|guarantee[ds]?)\b/i,
];
export const breaksReplyRules = (reply: string) => FORBIDDEN.some((r) => r.test(reply));

export const SAFE_FALLBACK = "Thanks, I've passed that to the team. They'll confirm the details with you directly.";

export function fillTemplate(template: string, vars: { business: string; owner: string }): string {
  return template.replaceAll("{business}", vars.business).replaceAll("{owner}", vars.owner);
}
export const DEFAULT_MISSED_MESSAGE = "Hi! Sorry we missed your call to {business}. We're currently helping another customer. How can we help? Reply with a description of the job and we'll get back to you.";
export const DEFAULT_OOH_MESSAGE = "Hi, thanks for calling {business}. We're closed right now. Reply with a description of the job and we'll get back to you when we open.";

export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  const at = (i: number, ...b: number[]) => b.every((v, j) => bytes[i + j] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTOS_PER_LEAD = 10;
