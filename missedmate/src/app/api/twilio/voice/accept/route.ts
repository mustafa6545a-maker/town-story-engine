import { twilioRoute, xml } from "@/lib/server/twilio";

export const POST = twilioRoute(async (p, deps) => {
  if (!p.Digits || !p.ParentCallSid) return xml("<Hangup/>");
  await deps.db.update("calls", { twilio_call_sid: p.ParentCallSid }, { accepted: true });
  return xml();
});
