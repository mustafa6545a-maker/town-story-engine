import { one, type Db } from "@/lib/data/db";
import type { Business, Settings, Subscription } from "@/lib/domain/types";

export type Account = { business: Business; settings: Settings; subscription: Subscription | null };

export async function loadAccount(db: Db, businessId: string): Promise<Account | null> {
  const [business, settings, subscription] = await Promise.all([
    one(db, "businesses", { id: businessId }),
    one(db, "business_settings", { business_id: businessId }),
    one(db, "subscriptions", { business_id: businessId }),
  ]);
  return business && settings ? { business, settings, subscription } : null;
}
