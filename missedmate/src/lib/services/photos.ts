import { MAX_PHOTO_BYTES, MAX_PHOTOS_PER_LEAD, sniffImage } from "@/lib/domain/rules";
import type { Db } from "@/lib/data/db";
import { logActivity } from "./activity";

/** Trusts the file's bytes, not its name or the type the sender claimed. */
export async function savePhoto(db: Db, businessId: string, leadId: string, bytes: Uint8Array): Promise<{ ok: true } | { ok: false; error: string }> {
  if (bytes.byteLength === 0) return { ok: false, error: "That file is empty." };
  if (bytes.byteLength > MAX_PHOTO_BYTES) return { ok: false, error: "Photos must be 8 MB or smaller." };
  const type = sniffImage(bytes);
  if (!type) return { ok: false, error: "Only JPEG, PNG or WebP photos can be uploaded." };
  if ((await db.count("lead_photos", { where: { business_id: businessId, lead_id: leadId } })) >= MAX_PHOTOS_PER_LEAD) {
    return { ok: false, error: `A maximum of ${MAX_PHOTOS_PER_LEAD} photos can be added.` };
  }
  const path = `${businessId}/${leadId}/${crypto.randomUUID()}.${type.split("/")[1]}`;
  await db.putFile(path, bytes, type);
  await db.insert("lead_photos", { business_id: businessId, lead_id: leadId, storage_path: path, content_type: type, size_bytes: bytes.byteLength });
  await logActivity(db, businessId, "photo_added", "Customer added a photo", leadId);
  return { ok: true };
}
