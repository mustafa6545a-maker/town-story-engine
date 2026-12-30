import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Empty } from "@/components/ui/empty";
import { timeAgo } from "@/lib/domain/time";
import { formatPhone } from "@/lib/domain/uk";
import type { Ctx } from "@/lib/server/context";
import { cn } from "@/lib/utils";

export async function ConversationList({ ctx, active }: { ctx: Ctx; active?: string }) {
  const convos = await ctx.db.select("conversations", { where: { business_id: ctx.business.id }, order: { by: "last_message_at" }, limit: 100 });
  const leads = convos.length ? await ctx.db.select("leads", { where: { business_id: ctx.business.id, id: convos.map((c) => c.lead_id) } }) : [];
  const byId = new Map(leads.map((l) => [l.id, l]));
  if (!convos.length) return <Empty icon={MessagesSquare} title="No conversations yet">They start when you miss a call or a customer texts your number.</Empty>;
  return (
    <ul className="divide-y divide-line">
      {convos.map((c) => {
        const lead = byId.get(c.lead_id);
        return (
          <li key={c.id}>
            <Link href={`/app/conversations/${c.id}`} aria-current={c.id === active ? "page" : undefined} className={cn("block px-4 py-3 hover:bg-hover", c.id === active && "bg-hover")}>
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{lead?.customer_name ?? formatPhone(c.phone)}</span>
                <time className="shrink-0 text-xs text-faint">{timeAgo(c.last_message_at)}</time>
              </span>
              <span className="mt-1 flex items-center justify-between gap-2">
                <span className="truncate text-sm text-muted">{lead?.job_description ?? "No job details yet"}</span>
                {c.needs_attention ? <Badge tone="warn">Needs you</Badge> : c.mode === "human" ? <Badge>Yours</Badge> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
