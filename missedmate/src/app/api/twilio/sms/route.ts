import { after } from "next/server";
import { MAX_PHOTO_BYTES } from "@/lib/domain/rules";
import { env } from "@/lib/server/env";
import { accountByNumber, twilioRoute, xml } from "@/lib/server/twilio";
import { alertOwner, receiveSms } from "@/lib/services/inbound";
import { savePhoto } from "@/lib/services/photos";
import { runReceptionist } from "@/lib/services/receptionist";
import { formatPhone } from "@/lib/domain/uk";
import type { Deps } from "@/lib/services/deps";

async function saveMedia(deps: Deps, businessId: string, leadId: string, p: Record<string, string>) {
  for (let i = 0; i < Math.min(Number(p.NumMedia || 0), 5); i++) {
    const url = new URL(p[`MediaUrl${i}`]);
    // Our Twilio password is only ever sent to Twilio.
    if (url.protocol !== "https:" || url.hostname !== "api.twilio.com") continue;
    const res = await fetch(url, { headers: { Authorization: `Basic ${Buffer.from(`${env.twilioSid()}:${env.twilioToken()}`).toString("base64")}` }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok || Number(res.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) continue;
    await savePhoto(deps.db, businessId, leadId, new Uint8Array(await res.arrayBuffer()));
  }
}

export const POST = twilioRoute(async (p, deps) => {
  const account = await accountByNumber(deps, p.To);
  if (!account) return xml();
  const result = await receiveSms(deps, account, { from: p.From, body: p.Body ?? "", sid: p.MessageSid });
  if (result.status === "stored") {
    // Answer Twilio at once; the slower work happens after the response.
    after(async () => {
      try {
        await saveMedia(deps, account.business.id, result.lead.id, p);
        if (result.wantsAi) await runReceptionist(deps, account, result.conversation.id, result.message.id);
        else await alertOwner(deps, account, `New reply from ${formatPhone(result.lead.phone)}`, `reply:${result.conversation.id}`);
      } catch (e) {
        console.error("sms follow-on work failed", e instanceof Error ? e.message : e);
      }
    });
  }
  return xml();
});
