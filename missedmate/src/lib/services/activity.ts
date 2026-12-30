import type { Db } from "@/lib/data/db";

export async function logActivity(db: Db, business_id: string, type: string, summary: string, lead_id: string | null = null) {
  await db.insert("activity_logs", { business_id, type, summary, lead_id });
}
