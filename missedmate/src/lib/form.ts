import type { z } from "zod";

export type ActionState = { ok?: boolean; message?: string; errors?: Record<string, string>; values?: Record<string, string> };

export function parseForm<S extends z.ZodType>(schema: S, form: FormData): { data: z.infer<S> } | { state: ActionState } {
  const raw = Object.fromEntries([...form.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$"))) as Record<string, string>;
  const result = schema.safeParse(raw);
  if (result.success) return { data: result.data };
  const errors: Record<string, string> = {};
  for (const i of result.error.issues) errors[String(i.path[0] ?? "form")] ??= i.message;
  // Hand the typed values back so a failed submit does not wipe the form. Never echo passwords.
  const values = Object.fromEntries(Object.entries(raw).filter(([k]) => !k.toLowerCase().includes("password")));
  return { state: { ok: false, message: "Please check the highlighted fields.", errors, values } };
}
