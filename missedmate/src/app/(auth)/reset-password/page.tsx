import type { Metadata } from "next";
import { updatePassword } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Input } from "@/components/ui/fields";

export const metadata: Metadata = { title: "Choose a new password" };

export default function Reset() {
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">Choose a new password</h1>
      <ActionForm action={updatePassword} className="space-y-4">
        <Input label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters." required />
        <Input label="Confirm password" name="confirm_password" type="password" autoComplete="new-password" required />
        <SubmitButton className="w-full" pendingLabel="Saving…">Save password</SubmitButton>
      </ActionForm>
    </>
  );
}
