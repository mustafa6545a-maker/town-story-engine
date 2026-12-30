import { one } from "@/lib/data/db";
import { getContext } from "@/lib/server/context";

/** Photos are private: the signed-in user must be able to see the row before any bytes are read. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getContext();
  if (!ctx) return new Response("Unauthorised", { status: 401 });
  const { id } = await params;
  const photo = /^[0-9a-f-]{36}$/.test(id) ? await one(ctx.db, "lead_photos", { id, business_id: ctx.business.id }) : null;
  if (!photo) return new Response("Not found", { status: 404 });
  const file = await ctx.system().db.getFile(photo.storage_path);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.bytes.slice().buffer, {
    headers: { "Content-Type": photo.content_type, "Cache-Control": "private, max-age=300", "Content-Security-Policy": "default-src 'none'", "X-Content-Type-Options": "nosniff" },
  });
}
