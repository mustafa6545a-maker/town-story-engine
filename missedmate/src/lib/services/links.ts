import { createHash, randomBytes } from "node:crypto";
import { one, type Db } from "@/lib/data/db";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const LINK_DAYS = 14;

/** A private link for one customer to add photos or ask for a time. The token is never stored. */
export async function createCustomerLink(db: Db, appUrl: string, businessId: string, leadId: string, now: Date) {
  const token = randomBytes(18).toString("base64url");
  await db.insert("customer_links", { business_id: businessId, lead_id: leadId, token_hash: hash(token), expires_at: new Date(now.getTime() + LINK_DAYS * 86_400_000).toISOString() });
  return `${appUrl}/r/${token}`;
}

export async function resolveCustomerLink(db: Db, token: string, now = new Date()) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const link = await one(db, "customer_links", { token_hash: hash(token) });
  return link && new Date(link.expires_at) > now ? link : null;
}
