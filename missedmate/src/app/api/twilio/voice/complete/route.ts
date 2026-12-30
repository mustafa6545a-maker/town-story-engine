import { accountByNumber, twilioRoute, xml } from "@/lib/server/twilio";
import { finishCall } from "@/lib/services/calls";

/** The number's "call status changes" webhook: catches callers who hang up while it is still ringing. */
export const POST = twilioRoute(async (p, deps) => {
  if (p.CallStatus === "completed" || p.CallStatus === "no-answer" || p.CallStatus === "busy" || p.CallStatus === "canceled") {
    const account = await accountByNumber(deps, p.To);
    if (account) await finishCall(deps, account, p.CallSid, { dialStatus: null });
  }
  return xml();
});
