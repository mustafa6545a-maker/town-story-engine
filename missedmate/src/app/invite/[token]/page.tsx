import type { Metadata } from "next";
import Link from "next/link";
import { acceptInvite } from "@/app/actions/settings";
import { AccountsSetup } from "@/components/app/accounts-setup";
import { Button } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Logo } from "@/components/ui/logo";
import { getSession } from "@/lib/server/context";

export const metadata: Metadata = { title: "Join your team", robots: { index: false } };

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getSession();
  const next = `/invite/${token}`;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <Logo />
      <h1 className="mb-2 mt-8 text-xl font-semibold">Join your team on MissedMate</h1>
      <AccountsSetup />
      {user ? (
        <>
          <p className="mb-4 text-sm text-muted">Signed in as {user.email}.</p>
          <ActionForm action={acceptInvite} className="space-y-3">
            <input type="hidden" name="token" value={token} />
            <SubmitButton className="w-full" pendingLabel="Joining…">Accept invite</SubmitButton>
          </ActionForm>
          <Button asChild variant="ghost" className="mt-2"><Link href="/app">Go to dashboard</Link></Button>
        </>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">Sign in or create an account with the email address that was invited.</p>
          <div className="grid gap-2">
            <Button asChild><Link href={`/signup?next=${next}`}>Create account</Link></Button>
            <Button asChild variant="secondary"><Link href={`/login?next=${next}`}>Sign in</Link></Button>
          </div>
        </>
      )}
    </main>
  );
}
