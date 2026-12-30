"use client";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { createContext, useActionState, useContext, useTransition, useState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/form";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message) return null;
  const Icon = state.ok ? CircleCheck : CircleAlert;
  return (
    <p role={state.ok ? "status" : "alert"} className={cn("flex items-start gap-2 text-sm", state.ok ? "text-good" : "text-bad")}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      {state.message}
    </p>
  );
}

export function SubmitButton({ children, pendingLabel, ...p }: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || p.disabled} {...p}>
      {pending && <LoaderCircle aria-hidden className="animate-spin" />}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

const Ctx = createContext<ActionState>({});
export const useFormState = () => useContext(Ctx);

/** A form wired to a server action, with its success and error message. */
export function ActionForm({ action, children, className, resetOnSuccess }: {
  action: (state: ActionState, data: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [key, setKey] = useState(0);
  const [state, run] = useActionState(async (s: ActionState, data: FormData) => {
    const next = await action(s, data);
    if (next.ok && resetOnSuccess) setKey((k) => k + 1);
    return next;
  }, {});
  return (
    <Ctx value={state}>
      <form key={key} action={run} className={className} noValidate>
        {children}
        <FormMessage state={state} />
      </form>
    </Ctx>
  );
}

/** A button that runs a server action directly, with optional confirmation. */
export function ActionButton({ action, confirm, children, ...p }: Omit<React.ComponentProps<typeof Button>, "onClick" | "action"> & { action: () => Promise<ActionState>; confirm?: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>({});
  return (
    <span className="inline-flex flex-col items-start gap-1.5">
      <Button type="button" disabled={pending} {...p} onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => setState((await action()) ?? {}));
      }}>
        {pending && <LoaderCircle aria-hidden className="animate-spin" />}
        {children}
      </Button>
      <FormMessage state={state} />
    </span>
  );
}
