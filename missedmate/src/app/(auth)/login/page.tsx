import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "@/app/actions/auth";
import { AccountsSetup } from "@/components/app/accounts-setup";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Input } from "@/components/ui/fields";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      <h1 className="text-xl font-semibold">Sign in</h1>
      <p className="mb-6 mt-1 text-sm text-muted">New here? <Link className="text-accent hover:underline" href="/signup">Create an account</Link></p>
      <AccountsSetup />
      {error === "link" && <p role="alert" className="mb-4 text-sm text-bad">That email link has expired or was already used. Sign in, or request a new one.</p>}
      <ActionForm action={signIn} className="space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <Input label="Email" name="email" type="email" autoComplete="email" required />
        <Input label="Password" name="password" type="password" autoComplete="current-password" required />
        <SubmitButton className="w-full" pendingLabel="Signing in…">Sign in</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-sm"><Link className="text-muted hover:text-fg" href="/forgot-password">Forgot your password?</Link></p>
    </>
  );
}
