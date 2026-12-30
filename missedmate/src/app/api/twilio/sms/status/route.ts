import { twilioRoute, xml } from "@/lib/server/twilio";
import { logActivity } from "@/lib/services/activity";

export const POST = twilioRoute(async (p, deps) => {
  if (p.MessageStatus === "delivered") {
    await deps.db.update("messages", { twilio_sid: p.MessageSid }, { status: "delivered", error: null });
  } else if (p.MessageStatus === "failed" || p.MessageStatus === "undelivered") {
    // The network refused it. Resending would most likely fail again, so tell the owner instead.
    const rows = await deps.db.update("messages", { twilio_sid: p.MessageSid, status: ["sent", "queued", "delivered"] }, { status: "failed", error: `Not delivered (${p.ErrorCode ?? "unknown"})` });
    for (const m of rows) {
      const [convo] = await deps.db.update("conversations", { id: m.conversation_id }, { needs_attention: true });
      await logActivity(deps.db, m.business_id, "sms_failed", "A text message was not delivered", convo?.lead_id);
    }
  }
  return xml();
});
