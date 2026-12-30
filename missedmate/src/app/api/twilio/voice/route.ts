import { after } from "next/server";
import { entitlements } from "@/lib/domain/plans";
import { isDialable, isUkMobile, normalizePhone } from "@/lib/domain/uk";
import { accountByNumber, esc, hookUrl, say, twilioRoute, xml } from "@/lib/server/twilio";
import { finishCall, recordIncomingCall } from "@/lib/services/calls";

/** A customer has rung the business's MissedMate number. */
export const POST = twilioRoute(async (p, deps) => {
  const account = await accountByNumber(deps, p.To);
  if (!account) return xml(say("Sorry, this number is not in use.") + "<Hangup/>");
  const { business, settings } = account;
  await recordIncomingCall(deps, business.id, p.CallSid, p.From);
  const from = normalizePhone(p.From);
  const willText = !!from && isUkMobile(from) && settings.auto_reply_enabled && entitlements(account.subscription).active;
  const goodbye = willText ? "Sorry, we can't take your call right now. We'll send you a text message shortly." : "Sorry, we can't take your call right now. Please try again later.";

  // In forwarded mode the owner's phone already rang out and passed the call to us.
  // Ringing it again would loop, as would a caller who is the owner's phone.
  if (settings.call_mode === "forwarded" || !isDialable(business.phone) || from === business.phone) {
    after(() => finishCall(deps, account, p.CallSid, { dialStatus: null }).catch((e) => console.error(e)));
    return xml(say(goodbye) + "<Hangup/>");
  }

  const number = settings.call_screening
    ? `<Number url="${esc(hookUrl("voice/whisper"))}">${esc(business.phone)}</Number>`
    : `<Number statusCallback="${esc(hookUrl("voice/answered"))}" statusCallbackEvent="answered">${esc(business.phone)}</Number>`;
  return xml(`<Dial timeout="${settings.ring_seconds}" answerOnBridge="true" action="${esc(hookUrl("voice/action"))}" method="POST">${number}</Dial>`);
});
