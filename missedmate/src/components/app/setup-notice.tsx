import { PlugZap } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shown wherever a service has no keys yet, so nothing pretends to be connected. */
export function SetupNotice({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="note" className={cn("rounded-lg border border-warn/30 bg-warn/5 p-4 text-sm", className)}>
      <p className="flex items-center gap-2 font-medium text-warn"><PlugZap aria-hidden className="size-4" />{title}</p>
      <div className="mt-1.5 space-y-1 text-muted [&_code]:rounded [&_code]:bg-raised [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs [&_code]:text-fg">{children}</div>
    </div>
  );
}
