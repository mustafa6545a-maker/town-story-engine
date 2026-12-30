"use client";
import { Bot, Check, Send, UserRound } from "lucide-react";
import { simulateCustomerReply } from "@/app/actions/demo";
import { markHandled, sendReply, setConversationMode } from "@/app/actions/inbox";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/form";
import { Textarea } from "@/components/ui/fields";

export function ModeControls({ id, mode, attention }: { id: string; mode: "ai" | "human"; attention: boolean }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      {attention && <ActionButton variant="ghost" size="sm" action={() => markHandled(id)}><Check aria-hidden />Mark handled</ActionButton>}
      {mode === "ai"
        ? <ActionButton variant="secondary" size="sm" action={() => setConversationMode(id, "human")}><UserRound aria-hidden />Take over</ActionButton>
        : <ActionButton variant="secondary" size="sm" action={() => setConversationMode(id, "ai")}><Bot aria-hidden />Hand back to assistant</ActionButton>}
    </div>
  );
}

export function Composer({ id, demo }: { id: string; demo: boolean }) {
  return (
    <div className="border-t border-line p-4">
      {demo && (
        <ActionForm action={simulateCustomerReply} resetOnSuccess className="mb-4 space-y-2 rounded-md border border-dashed border-line-strong p-3">
          <input type="hidden" name="conversation_id" value={id} />
          <Textarea label="Reply as the customer (demo only)" name="body" placeholder="My boiler has stopped working" maxLength={480} />
          <SubmitButton size="sm" variant="secondary" pendingLabel="Receiving…">Receive this text</SubmitButton>
        </ActionForm>
      )}
      <ActionForm action={sendReply} resetOnSuccess className="space-y-2">
        <input type="hidden" name="conversation_id" value={id} />
        <Textarea label="Your reply" name="body" maxLength={640} hint="Sending a message takes over from the assistant." />
        <SubmitButton size="sm" pendingLabel="Sending…"><Send aria-hidden />Send text</SubmitButton>
      </ActionForm>
    </div>
  );
}
