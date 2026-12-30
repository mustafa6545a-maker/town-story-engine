"use client";
import { MessagesSquare, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { openConversation } from "@/app/actions/inbox";
import { deleteLead, setLeadStatus } from "@/app/actions/leads";
import { Button } from "@/components/ui/button";
import { ActionButton, FormMessage } from "@/components/ui/form";
import type { ActionState } from "@/lib/form";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/domain/types";

export function StatusSelect({ leadId, status }: { leadId: string; status: LeadStatus }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>({});
  return (
    <div>
      <select aria-label="Lead status" className="field h-11 w-40 capitalize sm:h-9" value={status} disabled={pending}
        onChange={(e) => start(async () => setState(await setLeadStatus(leadId, e.target.value)))}>
        {LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}
      </select>
      <FormMessage state={state} />
    </div>
  );
}

export function MessageButton({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="secondary" disabled={pending} onClick={() => start(async () => {
      const convo = await openConversation(leadId);
      if (convo) router.push(`/app/conversations/${convo.id}`);
    })}><MessagesSquare aria-hidden />{pending ? "Opening…" : "Message"}</Button>
  );
}

export function DeleteLead({ leadId }: { leadId: string }) {
  return (
    <ActionButton variant="danger" size="sm" action={() => deleteLead(leadId)} confirm="Delete this lead with its messages, notes and photos? This cannot be undone.">
      <Trash2 aria-hidden />Delete lead
    </ActionButton>
  );
}
