import type { Metadata } from "next";
import { Legal } from "@/components/marketing/legal";

export const metadata: Metadata = { title: "Privacy" };
export default function Privacy() {
  return <Legal title="Privacy notice" sections={[
    ["Who is responsible", "Each business using MissedMate is the controller of its customers' information. MissedMate processes it on the business's behalf to provide the service."],
    ["What we hold", "Account details; business details; caller phone numbers and call outcomes; text messages; and anything a customer chooses to provide, such as name, postcode, job description, email, preferred times and photos."],
    ["Why", "To reply to missed calls and enquiries, organise leads, send requested follow-ups, take payment and keep the service secure."],
    ["Who processes it", "Supabase (database and file storage), Twilio (calls and texts), Anthropic (AI replies, where enabled), Stripe (payments) and the hosting provider. Some process data outside the UK under appropriate safeguards."],
    ["Opting out", "Reply STOP to any text to stop receiving messages from that business."],
    ["Your rights", "You may ask to access, correct or delete your information. Contact the business you called. You can also complain to the Information Commissioner's Office."],
    ["Retention", "Businesses can delete leads and their messages at any time. The operator must state its retention periods here."],
    ["Cookies", "Only essential cookies are used: to keep you signed in and, if you open the demo, to hold your demo session."],
  ]} />;
}
