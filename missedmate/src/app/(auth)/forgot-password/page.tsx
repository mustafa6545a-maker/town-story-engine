import type { Metadata } from "next";
import Link from "next/link";
import { requestPasswordReset } from "@/app/actions/auth";
import { AccountsSetup } from "@/components/app/accounts-setup";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Input } from "@/components/ui/fields";

export const metadata: Metadata = { title: "Reset password" };

export default function Forgot() {
  return (
    <>
      <h1 className="text-xl font-semibold">Reset your password</h1>
      <p className="mb-6 mt-1 text-sm text-muted">We&apos;ll email you a link.</p>
      <AccountsSetup />
      <ActionForm action={requestPasswordReset} className="space-y-4">
        <Input label="Email" name="email" type="email" autoComplete="email" required />
        <SubmitButton className="w-full" pendingLabel="Sending…">Send reset link</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-sm"><Link className="text-muted hover:text-fg" href="/login">Back to sign in</Link></p>
    </>
  );
}
