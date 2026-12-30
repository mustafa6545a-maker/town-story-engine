"use client";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Input, Select, Textarea } from "@/components/ui/fields";
import type { ActionState } from "@/lib/form";
import { LEAD_STATUSES, URGENCIES, type Lead } from "@/lib/domain/types";
import { formatPhone } from "@/lib/domain/uk";

export function LeadForm({ action, lead, submit }: { action: (s: ActionState, d: FormData) => Promise<ActionState>; lead?: Lead; submit: string }) {
  return (
    <ActionForm action={action} className="space-y-4 p-5">
      {lead && <input type="hidden" name="lead_id" value={lead.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Customer name" name="customer_name" defaultValue={lead?.customer_name ?? ""} />
        <Input label="Phone" name="phone" type="tel" defaultValue={lead ? formatPhone(lead.phone) : ""} readOnly={!!lead} hint={lead ? "The number this conversation belongs to." : undefined} />
        <Input label="Email" name="email" type="email" defaultValue={lead?.email ?? ""} />
        <Input label="Postcode" name="postcode" defaultValue={lead?.postcode ?? ""} />
        <Input label="Service" name="service" placeholder="e.g. Leak repair" defaultValue={lead?.service ?? ""} />
        <Input label="Estimated value (£)" name="estimated_value" inputMode="decimal" defaultValue={lead?.estimated_value_pence != null ? String(lead.estimated_value_pence / 100) : ""} />
        <Select label="Urgency" name="urgency" defaultValue={lead?.urgency ?? "unknown"}>{URGENCIES.map((u) => <option key={u} value={u}>{u[0].toUpperCase() + u.slice(1)}</option>)}</Select>
        <Select label="Status" name="status" defaultValue={lead?.status ?? "new"}>{LEAD_STATUSES.map((u) => <option key={u} value={u}>{u[0].toUpperCase() + u.slice(1)}</option>)}</Select>
      </div>
      <Textarea label="Job description" name="job_description" defaultValue={lead?.job_description ?? ""} />
      <SubmitButton pendingLabel="Saving…">{submit}</SubmitButton>
    </ActionForm>
  );
}
