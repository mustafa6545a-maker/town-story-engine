"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEFAULT_MISSED_MESSAGE, DEFAULT_OOH_MESSAGE } from "@/lib/domain/rules";
import { parseForm, type ActionState } from "@/lib/form";
import { businessSchema, checkbox, styleSchema } from "@/lib/schemas";
import { readHours } from "@/lib/hours-form";
import { has } from "@/lib/server/env";
import { userClient } from "@/lib/server/supabase";

const schema = businessSchema.extend({
  emergency_available: checkbox,
  emergency_instructions: z.string().trim().max(240, "Keep this under 240 characters"),
  response_style: styleSchema,
});

export async function createBusiness(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseForm(schema, form);
  if ("state" in parsed) return parsed.state;
  const hours = readHours(form);
  if ("error" in hours) return { ok: false, message: hours.error };
  if (!has.supabase()) return { ok: false, message: "Accounts are not connected yet." };
  const { emergency_available, emergency_instructions, response_style, ...business } = parsed.data;
  const supabase = await userClient();
  const { error } = await supabase.rpc("create_business", {
    business,
    settings: { opening_hours: hours.hours, missed_call_message: DEFAULT_MISSED_MESSAGE, out_of_hours_message: DEFAULT_OOH_MESSAGE, emergency_available, emergency_instructions, response_style },
  });
  if (error && !error.message.includes("already exists")) {
    console.error("create_business failed", error.message);
    return { ok: false, message: "We couldn't create your business. Please try again." };
  }
  redirect("/app?welcome=1");
}
