"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { BarChart3, Bot, CalendarClock, CreditCard, LayoutDashboard, Menu, MessagesSquare, PhoneMissed, Settings, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/ui/logo";
import { cn } from "@/lib/utils";

const NAV = [
  ["/app", "Overview", LayoutDashboard], ["/app/leads", "Leads", Users], ["/app/conversations", "Conversations", MessagesSquare],
  ["/app/calls", "Missed Calls", PhoneMissed], ["/app/bookings", "Bookings", CalendarClock], ["/app/receptionist", "AI Receptionist", Bot],
  ["/app/analytics", "Analytics", BarChart3], ["/app/settings", "Settings", Settings], ["/app/billing", "Billing", CreditCard],
] as const;

export type Counts = Partial<Record<string, number>>;

function Nav({ counts, onNavigate }: { counts: Counts; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Dashboard">
      <ul className="space-y-0.5">
        {NAV.map(([href, label, Icon]) => {
          const active = href === "/app" ? path === href : path.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                className={cn("flex h-11 items-center gap-3 rounded-md px-3 text-sm lg:h-9", active ? "bg-hover font-medium text-fg" : "text-muted hover:bg-raised hover:text-fg")}>
                <Icon aria-hidden className={cn("size-4", active && "text-accent")} />
                {label}
                {!!counts[href] && <span className="ml-auto rounded bg-accent-soft px-1.5 text-xs tabular-nums text-[#8cc0ff]">{counts[href]}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Sidebar({ business, counts, footer }: { business: string; counts: Counts; footer: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const body = (close?: () => void) => (
    <>
      <p className="mb-3 mt-5 truncate px-3 text-xs font-medium text-faint">{business}</p>
      <div className="flex-1 overflow-y-auto"><Nav counts={counts} onNavigate={close} /></div>
      <div className="border-t border-line pt-3">{footer}</div>
    </>
  );
  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-surface p-3 lg:flex">
        <div className="px-2 pt-2"><Logo href="/app" /></div>
        {body()}
      </aside>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
        <Logo href="/app" />
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger className="grid size-11 cursor-pointer place-items-center rounded-md hover:bg-hover" aria-label="Open menu"><Menu className="size-5" /></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
            <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 right-0 z-50 flex w-72 max-w-[85vw] animate-rise flex-col border-l border-line bg-surface p-3">
              <div className="flex items-center justify-between">
                <Dialog.Title className="px-3 text-sm font-semibold">Menu</Dialog.Title>
                <Dialog.Close className="grid size-11 cursor-pointer place-items-center rounded-md hover:bg-hover" aria-label="Close menu"><X className="size-5" /></Dialog.Close>
              </div>
              {body(() => setOpen(false))}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </>
  );
}
