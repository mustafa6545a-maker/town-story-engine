"use client";
import { PhoneMissed } from "lucide-react";
import { simulateMissedCall } from "@/app/actions/demo";
import { ActionForm, SubmitButton } from "@/components/ui/form";

export function SimulateCall() {
  return (
    <div className="card mb-6 flex flex-col gap-3 p-4">
      <div>
        <p className="text-sm font-semibold">Try the missed-call flow</p>
        <p className="text-sm text-muted">Runs the same steps as a real call against your private demo data. Nothing is sent to anyone.</p>
      </div>
      <ActionForm action={simulateMissedCall} className="flex flex-col items-start gap-3">
        <SubmitButton pendingLabel="Ringing…"><PhoneMissed aria-hidden />Simulate a missed call</SubmitButton>
      </ActionForm>
    </div>
  );
}
