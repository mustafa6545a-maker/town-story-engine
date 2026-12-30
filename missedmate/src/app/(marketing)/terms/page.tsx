import type { Metadata } from "next";
import { Legal } from "@/components/marketing/legal";

export const metadata: Metadata = { title: "Terms" };
export default function Terms() {
  return <Legal title="Terms of service" sections={[
    ["The service", "MissedMate sends text messages in response to missed calls, helps collect enquiry details and provides tools to manage leads. It depends on phone networks and other providers, so delivery cannot be guaranteed. It is not an emergency service."],
    ["Your responsibilities", "Use it only for genuine enquiries to your own business. Follow UK GDPR and the Privacy and Electronic Communications Regulations. Do not send marketing to people who have not agreed to it."],
    ["AI replies", "Automated replies can be wrong. Review your conversations. You remain responsible for quotes, appointments and advice."],
    ["Payment", "Plans are billed monthly in advance through Stripe and renew until cancelled. Text allowances reset each calendar month."],
    ["Cancellation", "Cancel at any time from the billing page. Access to paid features continues to the end of the paid period."],
  ]} />;
}
