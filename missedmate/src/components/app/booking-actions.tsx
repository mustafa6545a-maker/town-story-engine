"use client";
import { decide } from "@/app/actions/inbox";
import { ActionForm, SubmitButton } from "@/components/ui/form";

export function BookingActions({ id }: { id: string }) {
  return (
    <ActionForm action={decide} className="flex flex-col gap-3">
      <input type="hidden" name="booking_id" value={id} />
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton name="action" value="accept" size="sm">Accept</SubmitButton>
        <SubmitButton name="action" value="decline" size="sm" variant="danger">Decline</SubmitButton>
        <span className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <input type="datetime-local" name="suggested_at" aria-label="Another time to suggest" className="field h-11 w-auto sm:h-8" />
          <SubmitButton name="action" value="suggest" size="sm" variant="secondary">Suggest time</SubmitButton>
        </span>
      </div>
    </ActionForm>
  );
}
