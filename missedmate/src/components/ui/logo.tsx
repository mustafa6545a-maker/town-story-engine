import { PhoneMissed } from "lucide-react";
import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid size-7 place-items-center rounded-md bg-accent-strong text-white"><PhoneMissed aria-hidden className="size-4" /></span>
      MissedMate
    </Link>
  );
}
