import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import { signOut } from "@/app/actions/auth";
import { Sidebar } from "@/components/app/sidebar";
import { Button } from "@/components/ui/button";
import { entitlements } from "@/lib/domain/plans";
import { requireContext } from "@/lib/server/context";
import Link from "next/link";

export const metadata: Metadata = { robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContext();
  const bid = ctx.business.id;
  const [attention, bookings, fresh] = await Promise.all([
    ctx.db.count("conversations", { where: { business_id: bid, needs_attention: true } }),
    ctx.db.count("bookings", { where: { business_id: bid, status: ["requested", "customer_agreed"] } }),
    ctx.db.count("leads", { where: { business_id: bid, status: "new" } }),
  ]);
  const ent = entitlements(ctx.subscription);
  return (
    <div className="min-h-dvh">
      <Sidebar
        business={ctx.business.name}
        counts={{ "/app/conversations": attention, "/app/bookings": bookings, "/app/leads": fresh }}
        footer={ctx.demo ? (
          <form action="/demo/exit" method="post"><Button variant="secondary" className="w-full">Exit demo and sign up</Button></form>
        ) : (
          <form action={signOut}><Button variant="ghost" className="w-full justify-start"><LogOut aria-hidden />Sign out</Button></form>
        )}
      />
      <div className="lg:pl-60">
        {ctx.demo && (
          <p className="border-b border-accent/30 bg-accent-soft px-4 py-2 text-center text-sm">
            <strong className="font-semibold">Demo mode.</strong> Fictional business and customers. No texts, calls or payments are real.
          </p>
        )}
        {!ctx.demo && !ent.active && (
          <p role="alert" className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-center text-sm text-warn">
            {ent.trial ? "Your free trial has ended." : "Your subscription is not active."} Automatic texts are paused. <Link className="underline" href="/app/billing">Choose a plan</Link>
          </p>
        )}
        <main className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
