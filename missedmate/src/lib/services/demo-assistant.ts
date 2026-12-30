/** A scripted stand-in for the AI receptionist. It is used only in the demo and is labelled as scripted. */
import { detectEmergency } from "@/lib/domain/rules";
import { normalizePostcode } from "@/lib/domain/uk";
import type { AiProvider } from "./deps";

export const scriptedAssistant: AiProvider = {
  async respond({ known, history }) {
    const said = history.filter((h) => h.from === "customer").map((h) => h.text);
    const last = said.at(-1) ?? "";
    const postcode = said.map((s) => normalizePostcode(s.match(/[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}/i)?.[0])).find(Boolean) ?? known.postcode;
    const job = known.job_description ?? said.find((s) => s.length > 8 && !normalizePostcode(s)) ?? null;
    const named = last.match(/(?:i'?m|my name is|it'?s|this is)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/i)?.[1];
    const askedName = history.at(-2)?.text.includes("name");
    const name = known.customer_name ?? named ?? (askedName && /^[A-Za-z' -]{2,40}$/.test(last.trim()) ? last.trim() : null);
    const reply = !job ? "Thanks for your message. What job do you need help with?"
      : !postcode ? "Got it. What's your postcode, so we can check the service area?"
      : !name ? "Thank you. Could I take your name?"
      : "Thanks, I've passed those details to the team. They'll be in touch to arrange things.";
    return {
      reply, customer_name: name, postcode, email: null, service: null, job_description: job,
      urgency: detectEmergency(said.join(" ")) ? "emergency" : "normal", preferred_time: null,
      ask_for_photos: false, needs_human: false,
      summary: [job && `Job: ${job}`, postcode && `Postcode: ${postcode}`].filter(Boolean).join(". "),
    };
  },
};
