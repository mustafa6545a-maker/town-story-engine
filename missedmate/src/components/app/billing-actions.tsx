"use client";
import { openPortal, startCheckout } from "@/app/actions/billing";
import { ActionForm, SubmitButton } from "@/components/ui/form";

export function Checkout({ plan, label, primary }: { plan: string; label: string; primary?: boolean }) {
  return (
    <ActionForm action={startCheckout} className="space-y-2">
      <input type="hidden" name="plan" value={plan} />
      <SubmitButton className="w-full" variant={primary ? "primary" : "secondary"} pendingLabel="Opening Stripe…">{label}</SubmitButton>
    </ActionForm>
  );
}

export function Portal() {
  return (
    <ActionForm action={openPortal} className="flex flex-col items-start gap-2">
      <SubmitButton variant="secondary" pendingLabel="Opening…">Manage billing: change plan, card or cancel</SubmitButton>
    </ActionForm>
  );
}
