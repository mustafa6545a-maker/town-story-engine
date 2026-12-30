"use client";
import { Camera, CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { customerAcceptSuggestion, customerRequestBooking } from "@/app/actions/public";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/fields";

export function RequestForm({ token }: { token: string }) {
  return (
    <ActionForm action={customerRequestBooking} resetOnSuccess className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Input label="Preferred date and time" name="requested_at" type="datetime-local" required />
      <Textarea label="Anything we should know?" name="notes" maxLength={500} />
      <SubmitButton className="w-full" pendingLabel="Sending…">Send request</SubmitButton>
    </ActionForm>
  );
}

export function AcceptSuggestion({ token, at, label }: { token: string; at: string; label: string }) {
  return (
    <ActionForm action={customerAcceptSuggestion} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="suggested_at" value={at} />
      <SubmitButton className="w-full" pendingLabel="Sending…">Yes, {label} works</SubmitButton>
    </ActionForm>
  );
}

const MAX = 8 * 1024 * 1024;

export function PhotoUpload({ token }: { token: string }) {
  const [state, setState] = useState<{ busy?: boolean; ok?: string; error?: string }>({});
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > MAX) return setState({ error: "Photos must be 8 MB or smaller." });
    setState({ busy: true });
    try {
      const body = new FormData();
      body.set("photo", file);
      const res = await fetch(`/api/public/${token}/photos`, { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setState(res.ok ? { ok: "Photo sent. You can add another." } : { error: json.error ?? "Upload failed. Try again." });
    } catch {
      setState({ error: "Upload failed. Check your connection and try again." });
    }
    input.value = "";
  }
  return (
    <div className="space-y-3">
      <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-sm hover:bg-hover has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
        {state.busy ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <Camera aria-hidden className="size-5 text-accent" />}
        {state.busy ? "Uploading…" : "Take or choose a photo"}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={upload} disabled={state.busy} />
      </label>
      {state.ok && <p role="status" className="flex items-center gap-2 text-sm text-good"><CircleCheck aria-hidden className="size-4" />{state.ok}</p>}
      {state.error && <p role="alert" className="flex items-center gap-2 text-sm text-bad"><CircleAlert aria-hidden className="size-4" />{state.error}</p>}
    </div>
  );
}
