"use client";
/** Fields that pick up errors and previously typed values from the surrounding ActionForm. */
import * as Base from "./field";
import { useFormState } from "./form";

export function Input({ name, defaultValue, ...p }: React.ComponentProps<typeof Base.Input>) {
  const s = useFormState();
  return <Base.Input name={name} error={s.errors?.[name]} defaultValue={s.values?.[name] ?? defaultValue} {...p} />;
}
export function Textarea({ name, defaultValue, ...p }: React.ComponentProps<typeof Base.Textarea>) {
  const s = useFormState();
  return <Base.Textarea name={name} error={s.errors?.[name]} defaultValue={s.values?.[name] ?? defaultValue} {...p} />;
}
export function Select({ name, defaultValue, ...p }: React.ComponentProps<typeof Base.Select>) {
  const s = useFormState();
  const value = s.values?.[name] ?? defaultValue;
  return <Base.Select key={String(value)} name={name} error={s.errors?.[name]} defaultValue={value} {...p} />;
}
export const Toggle = Base.Toggle;
