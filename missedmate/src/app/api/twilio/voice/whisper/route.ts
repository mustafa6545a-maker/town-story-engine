import { esc, hookUrl, say, twilioRoute, xml } from "@/lib/server/twilio";

/** Played to the owner only. Voicemail cannot press a key, so it never counts as an answer. */
export const POST = twilioRoute(async () =>
  xml(`<Gather numDigits="1" timeout="6" action="${esc(hookUrl("voice/accept"))}" method="POST">${say("Business call. Press any key to answer.")}</Gather><Hangup/>`));
