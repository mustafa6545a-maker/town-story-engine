import { twilioRoute, xml } from "@/lib/server/twilio";

export const POST = twilioRoute(async (p, deps) => {
  if (p.ParentCallSid && p.CallStatus === "in-progress") await deps.db.update("calls", { twilio_call_sid: p.ParentCallSid }, { accepted: true });
  return xml();
});
