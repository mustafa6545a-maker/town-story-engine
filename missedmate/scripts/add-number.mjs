/**
 * Operator tool: add a Twilio number you own to the pool that businesses claim from.
 *   npm run numbers:add -- +447700900123
 * It points the number's webhooks at your app and records it in the database.
 */
import { createClient } from "@supabase/supabase-js";
import twilio from "twilio";

const need = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing from .env.local`);
  return value;
};

try {
  const number = process.argv[2];
  if (!/^\+44\d{9,10}$/.test(number ?? "")) throw new Error("Give the number like +447700900123");
  const app = need("NEXT_PUBLIC_APP_URL").replace(/\/$/, "");
  if (!app.startsWith("https://")) throw new Error("NEXT_PUBLIC_APP_URL must be your public https:// address, so Twilio can reach it");
  const client = twilio(need("TWILIO_ACCOUNT_SID"), need("TWILIO_AUTH_TOKEN"));
  const db = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

  const [owned] = await client.incomingPhoneNumbers.list({ phoneNumber: number, limit: 1 });
  if (!owned) throw new Error(`Your Twilio account does not own ${number}. Buy it in the Twilio console first.`);
  if (!owned.capabilities.voice || !owned.capabilities.sms) throw new Error("That number needs both Voice and SMS.");

  await client.incomingPhoneNumbers(owned.sid).update({
    voiceUrl: `${app}/api/twilio/voice`, voiceMethod: "POST",
    statusCallback: `${app}/api/twilio/voice/complete`, statusCallbackMethod: "POST",
    smsUrl: `${app}/api/twilio/sms`, smsMethod: "POST",
  });
  const { error } = await db.from("phone_numbers").upsert({ number }, { onConflict: "number", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  console.log(`Done. ${number} is set up and waiting for a business to claim it under Settings.`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
