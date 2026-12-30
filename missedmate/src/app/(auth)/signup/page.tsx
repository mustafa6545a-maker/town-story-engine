import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "@/app/actions/auth";
import { AccountsSetup } from "@/components/app/accounts-setup";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Input } from "@/components/ui/fields";

export const metadata: Metadata = { title: "Start free" };

export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <>
      <h1 className="text-xl font-semibold">Start your free trial</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Already have an account? <Link className="text-accent hover:underline" href="/login">Sign in</Link></p>
      <AccountsSetup />
      <ActionForm action={signUp} className="space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <Input label="Your name" name="full_name" autoComplete="name" required />
        <Input label="Email" name="email" type="email" autoComplete="email" required />
        <Input label="Password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters." required />
        <SubmitButton className="w-full" pendingLabel="Creating account…">Create account</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-xs text-faint">By creating an account you agree to the <Link className="underline" href="/terms">terms</Link> and <Link className="underline" href="/privacy">privacy notice</Link>.</p>
    </>
  );
}
