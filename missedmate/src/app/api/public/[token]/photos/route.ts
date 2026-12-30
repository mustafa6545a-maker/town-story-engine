import { MAX_PHOTO_BYTES } from "@/lib/domain/rules";
import { liveDeps } from "@/lib/server/context";
import { has } from "@/lib/server/env";
import { allow, clientIp } from "@/lib/server/limit";
import { resolveCustomerLink } from "@/lib/services/links";
import { savePhoto } from "@/lib/services/photos";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!has.server()) return Response.json({ error: "Uploads are not available." }, { status: 503 });
  // Refuse oversized bodies before reading them into memory.
  const length = Number(request.headers.get("content-length"));
  if (!length || length > MAX_PHOTO_BYTES + 100_000) return Response.json({ error: "Photos must be 8 MB or smaller." }, { status: 413 });
  if (!(await allow(`upload:${await clientIp()}`, 600, 20))) return Response.json({ error: "Too many uploads. Try again shortly." }, { status: 429 });
  const deps = liveDeps();
  const link = await resolveCustomerLink(deps.db, (await params).token);
  if (!link) return Response.json({ error: "This link has expired." }, { status: 404 });
  const file = (await request.formData()).get("photo");
  if (!(file instanceof File)) return Response.json({ error: "Choose a photo." }, { status: 400 });
  const result = await savePhoto(deps.db, link.business_id, link.lead_id, new Uint8Array(await file.arrayBuffer()));
  return result.ok ? Response.json({ ok: true }) : Response.json({ error: result.error }, { status: 400 });
}
