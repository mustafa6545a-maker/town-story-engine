import { accountByNumber, say, twilioRoute, xml } from "@/lib/server/twilio";
import { finishCall } from "@/lib/services/calls";

/** Twilio reports how the forwarded call ended. */
export const POST = twilioRoute(async (p, deps) => {
  const account = await accountByNumber(deps, p.To);
  if (!account) return xml("<Hangup/>");
  const call = await finishCall(deps, account, p.CallSid, { dialStatus: p.DialCallStatus ?? null, bridged: p.DialBridged, duration: p.DialCallDuration ? Number(p.DialCallDuration) : null });
  if (call?.status !== "missed") return xml("<Hangup/>");
  return xml(say(call.auto_reply === "sent" ? "Sorry we missed you. We've just sent you a text message." : "Sorry we missed you. Please try again later.") + "<Hangup/>");
});
