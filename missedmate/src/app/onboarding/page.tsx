import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { getContext, getSession } from "@/lib/server/context";
import { OnboardingForm } from "./form";

export const metadata: Metadata = { title: "Set up your business" };

export default async function Onboarding() {
  const user = await getSession();
  if (!user) redirect("/login?next=/onboarding");
  const ctx = await getContext();
  if (ctx && !ctx.demo) redirect("/app");
  return (
    <main className="mx-auto max-w-xl px-5 py-10">
      <div className="flex items-center justify-between">
        <Logo />
        <form action={signOut}><Button variant="ghost" size="sm">Sign out</Button></form>
      </div>
      <h1 className="mb-1 mt-8 text-xl font-semibold">Set up your business</h1>
      <p className="mb-6 text-sm text-muted">Takes about two minutes. You can change anything later.</p>
      <OnboardingForm name={(user.user_metadata.full_name as string) ?? ""} email={user.email ?? ""} />
    </main>
  );
}
