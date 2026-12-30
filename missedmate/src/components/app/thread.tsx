import { formatDateTime } from "@/lib/domain/time";
import type { Message } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

const WHO = { customer: "Customer", ai: "AI receptionist", owner: "You", system: "Automatic" };

export function Thread({ messages, demo }: { messages: Message[]; demo?: boolean }) {
  return (
    <ol className="space-y-3">
      {messages.map((m) => {
        const out = m.direction === "outbound";
        return (
          <li key={m.id} className={cn("flex flex-col", out ? "items-end" : "items-start")}>
            <p className={cn("max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm", out ? "bg-accent-strong text-white" : "bg-raised", m.status === "failed" && "border border-bad bg-bad/10 text-fg")}>{m.body}</p>
            <p className="mt-1 text-xs text-faint">
              {m.author === "ai" && demo ? "Scripted demo assistant" : WHO[m.author]} · <time dateTime={m.created_at}>{formatDateTime(m.created_at)}</time>
              {out && <span className={m.status === "failed" ? "text-bad" : ""}> · {m.status === "failed" ? (m.next_retry_at ? "Failed, will retry" : "Not sent") : demo ? "Simulated" : m.status}</span>}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
