import { useId } from "react";
import { cn } from "@/lib/utils";

type Base = { label: string; name: string; error?: string; hint?: React.ReactNode; className?: string };

/** IDs are generated so two forms with the same field name can share a page. */
function Field({ label, error, hint, className, children }: Base & { children: (a11y: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode }) {
  const id = useId();
  const help = error || hint ? `${id}-help` : undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": help })}
      {hint && !error && <p id={help} className="text-xs text-faint">{hint}</p>}
      {error && <p id={help} className="text-xs text-bad">{error}</p>}
    </div>
  );
}

export function Input({ label, name, error, hint, className, ...p }: Base & Omit<React.ComponentProps<"input">, "name">) {
  return <Field {...{ label, name, error, hint, className }}>{(a) => <input className="field" name={name} {...a} {...p} />}</Field>;
}
export function Textarea({ label, name, error, hint, className, ...p }: Base & Omit<React.ComponentProps<"textarea">, "name">) {
  return <Field {...{ label, name, error, hint, className }}>{(a) => <textarea className="field" name={name} {...a} {...p} />}</Field>;
}
export function Select({ label, name, error, hint, className, children, ...p }: Base & Omit<React.ComponentProps<"select">, "name">) {
  return <Field {...{ label, name, error, hint, className }}>{(a) => <select className="field" name={name} {...a} {...p}>{children}</select>}</Field>;
}
export function Toggle({ label, name, hint, ...p }: { label: string; name: string; hint?: React.ReactNode } & Omit<React.ComponentProps<"input">, "name" | "type">) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-1">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-faint">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" role="switch" name={name} className="peer sr-only" {...p} />
        <span className="h-6 w-10 rounded-full bg-line-strong transition-colors peer-checked:bg-accent-strong peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-disabled:opacity-50" />
        <span className="absolute left-1 top-1 size-4 rounded-full bg-white transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}
