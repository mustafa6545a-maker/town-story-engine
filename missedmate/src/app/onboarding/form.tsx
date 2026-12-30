"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { createBusiness } from "@/app/actions/onboarding";
import { HoursFields } from "@/components/app/hours-fields";
import { Button } from "@/components/ui/button";
import { ActionForm, SubmitButton, useFormState } from "@/components/ui/form";
import { Input, Select, Textarea, Toggle } from "@/components/ui/fields";
import { CATEGORIES } from "@/lib/domain/categories";
import { DEFAULT_HOURS } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

const STEPS = ["Your business", "Opening hours", "Receptionist"];

export function OnboardingForm({ name, email }: { name: string; email: string }) {
  const [step, setStep] = useState(0);
  return (
    <>
      <ol className="mb-6 grid grid-cols-3 gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined}>
            <span className={cn("block h-0.5 rounded-full", i <= step ? "bg-accent" : "bg-line-strong")} />
            <span className={cn("mt-2 block text-xs", i === step ? "text-fg" : "text-faint")}>{s}</span>
          </li>
        ))}
      </ol>
      <ActionForm action={createBusiness} className="card space-y-5 p-5">
        {/* All steps stay in the page so every value is submitted together. */}
        <div className={cn("grid gap-4 sm:grid-cols-2", step !== 0 && "hidden")}>
          <Input label="Business name" name="name" autoComplete="organization" className="sm:col-span-2" />
          <Input label="Owner name" name="owner_name" autoComplete="name" defaultValue={name} />
          <Input label="Business email" name="email" type="email" defaultValue={email} />
          <Input label="Business phone" name="phone" type="tel" autoComplete="tel" hint="The phone you answer calls on." />
          <Input label="Business postcode" name="postcode" autoComplete="postal-code" />
          <Select label="Category" name="category" defaultValue="plumber" className="sm:col-span-2">
            {Object.entries(CATEGORIES).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
          </Select>
        </div>
        <div className={cn(step !== 1 && "hidden")}><HoursFields hours={DEFAULT_HOURS} /></div>
        <div className={cn("space-y-4", step !== 2 && "hidden")}>
          <Select label="How should replies sound?" name="response_style" defaultValue="friendly">
            <option value="friendly">Friendly</option><option value="professional">Professional</option><option value="concise">Short and to the point</option>
          </Select>
          <Toggle label="We take emergency call-outs" name="emergency_available" />
          <Textarea label="What should we tell someone with an emergency?" name="emergency_instructions" maxLength={240} hint="Optional. Safety advice about 999 and gas leaks is added automatically." />
        </div>
        <div className="flex justify-between gap-2 border-t border-line pt-4">
          <Button type="button" variant="ghost" onClick={() => setStep(step - 1)} className={cn(step === 0 && "invisible")}><ArrowLeft aria-hidden /> Back</Button>
          {step < 2
            ? <Button key="next" type="button" onClick={() => setStep(step + 1)}>Continue <ArrowRight aria-hidden /></Button>
            : <SubmitButton key="finish" pendingLabel="Setting up…">Finish setup</SubmitButton>}
        </div>
        <ErrorJump onStep={setStep} />
      </ActionForm>
    </>
  );
}

/** If the server rejects a field on an earlier step, take the user back to it. */
function ErrorJump({ onStep }: { onStep: (s: number) => void }) {
  const state = useFormState();
  useEffect(() => {
    const keys = Object.keys(state.errors ?? {});
    if (!keys.length) return;
    const t = setTimeout(() => onStep(keys.some((k) => ["name", "owner_name", "email", "phone", "postcode", "category"].includes(k)) ? 0 : 2));
    return () => clearTimeout(t);
  }, [state, onStep]);
  return null;
}
