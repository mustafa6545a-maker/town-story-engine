"use client";
import { Copy } from "lucide-react";
import { useActionState, useState } from "react";
import { claimNumber, inviteMember, removeMember, saveBusiness, saveFollowUps, saveHours, saveMessages, savePhoneSettings, saveReceptionist, type InviteState } from "@/app/actions/settings";
import { HoursFields } from "@/components/app/hours-fields";
import { Button } from "@/components/ui/button";
import { ActionButton, ActionForm, FormMessage, SubmitButton } from "@/components/ui/form";
import { Input, Select, Textarea, Toggle } from "@/components/ui/fields";
import * as Plain from "@/components/ui/field";
import { CATEGORIES } from "@/lib/domain/categories";
import type { Business, Settings } from "@/lib/domain/types";
import { formatPhone } from "@/lib/domain/uk";

/** Fieldset disables every control for people who may look but not change. */
function Form({ action, locked, submit = "Save", children }: { action: React.ComponentProps<typeof ActionForm>["action"]; locked: boolean; submit?: string; children: React.ReactNode }) {
  return (
    <ActionForm action={action} className="space-y-4 p-5">
      <fieldset disabled={locked} className="space-y-4">{children}</fieldset>
      {locked ? <p className="text-xs text-faint">Only owners and admins can change these.</p> : <SubmitButton pendingLabel="Saving…">{submit}</SubmitButton>}
    </ActionForm>
  );
}
type P = { settings: Settings; locked: boolean };

export function ReceptionistForm({ settings: s, locked }: P) {
  return (
    <Form action={saveReceptionist} locked={locked}>
      <Toggle label="AI receptionist replies to customers" name="ai_enabled" defaultChecked={s.ai_enabled} hint="Turn off to answer everything yourself." />
      <Select label="Tone" name="response_style" defaultValue={s.response_style}>
        <option value="friendly">Friendly</option><option value="professional">Professional</option><option value="concise">Short and to the point</option>
      </Select>
      <Textarea label="Your instructions" name="ai_instructions" defaultValue={s.ai_instructions} maxLength={1500} hint="For example: we don't do gas work; ask whether parking is available." />
      <Input label="Service area" name="service_area" defaultValue={s.service_area} placeholder="e.g. Leeds and 15 miles around" />
      <Toggle label="We take emergency call-outs" name="emergency_available" defaultChecked={s.emergency_available} />
      <Textarea label="Emergency instructions" name="emergency_instructions" defaultValue={s.emergency_instructions} maxLength={240} hint="Sent straight away when a message sounds like an emergency, after standard 999 or gas safety advice." />
    </Form>
  );
}

export function MessagesForm({ settings: s, locked }: P) {
  return (
    <Form action={saveMessages} locked={locked}>
      <Toggle label="Text back missed callers" name="auto_reply_enabled" defaultChecked={s.auto_reply_enabled} />
      <Toggle label="Also text when you're closed" name="send_outside_hours" defaultChecked={s.send_outside_hours} />
      <Textarea label="Missed-call message" name="missed_call_message" defaultValue={s.missed_call_message} maxLength={400} hint="{business} and {owner} are filled in. “Reply STOP to opt out” is added to the first text." />
      <Textarea label="Out-of-hours message" name="out_of_hours_message" defaultValue={s.out_of_hours_message} maxLength={400} />
      <Input label="Don't text the same number again for (minutes)" name="cooldown_minutes" type="number" min={15} max={10080} defaultValue={s.cooldown_minutes} />
    </Form>
  );
}

export function FollowUpForm({ settings: s, locked }: P) {
  return (
    <Form action={saveFollowUps} locked={locked}>
      <Toggle label="Nudge customers who don't reply" name="no_reply_follow_up" defaultChecked={s.no_reply_follow_up} hint="Once per lead, during opening hours." />
      <Input label="Wait before nudging (hours)" name="no_reply_hours" type="number" min={1} max={168} defaultValue={s.no_reply_hours} />
      <Toggle label="Remind me about uncontacted leads" name="owner_reminder" defaultChecked={s.owner_reminder} />
      <Input label="Remind me after (hours)" name="owner_reminder_hours" type="number" min={1} max={168} defaultValue={s.owner_reminder_hours} />
      <Toggle label="Follow up after quotes" name="quote_follow_up" defaultChecked={s.quote_follow_up} hint="Once, when a lead has been “Quoted” for a while. Keep it about their enquiry, not marketing." />
      <Input label="Wait after quoting (days)" name="quote_follow_up_days" type="number" min={1} max={60} defaultValue={s.quote_follow_up_days} />
      <Toggle label="Text my business phone when I'm needed" name="owner_alerts_sms" defaultChecked={s.owner_alerts_sms} hint="Uses your text allowance. Mobiles only." />
    </Form>
  );
}

export function HoursForm({ settings, locked }: P) {
  return <Form action={saveHours} locked={locked} submit="Save hours"><HoursFields hours={settings.opening_hours} /></Form>;
}

export function BusinessForm({ business: b, locked }: { business: Business; locked: boolean }) {
  return (
    <Form action={saveBusiness} locked={locked}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Business name" name="name" defaultValue={b.name} />
        <Input label="Owner name" name="owner_name" defaultValue={b.owner_name} />
        <Input label="Business email" name="email" type="email" defaultValue={b.email} />
        <Input label="Business phone" name="phone" type="tel" defaultValue={formatPhone(b.phone)} hint="Calls to your MissedMate number ring this phone." />
        <Select label="Category" name="category" defaultValue={b.category}>{Object.entries(CATEGORIES).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}</Select>
        <Input label="Postcode" name="postcode" defaultValue={b.postcode} />
      </div>
    </Form>
  );
}

export function PhoneForm({ settings: s, locked }: P) {
  const [mode, setMode] = useState(s.call_mode);
  return (
    <Form action={savePhoneSettings} locked={locked}>
      <Plain.Select label="How calls reach MissedMate" name="call_mode" value={mode} onChange={(e) => setMode(e.target.value as Settings["call_mode"])}>
        <option value="ring_first">Customers call my MissedMate number (it rings my phone)</option>
        <option value="forwarded">Customers call my own number (my phone diverts unanswered calls)</option>
      </Plain.Select>
      {mode === "forwarded" && <p role="note" className="rounded-md border border-warn/30 bg-warn/10 p-3 text-sm text-warn">Only choose this if your phone diverts <em>unanswered</em> calls. Every call reaching MissedMate is then treated as missed.</p>}
      <div className={mode === "forwarded" ? "hidden" : "space-y-4"}>
        <Input label="Ring my phone for (seconds)" name="ring_seconds" type="number" min={5} max={45} defaultValue={s.ring_seconds} />
        <Toggle label="Press a key to accept calls" name="call_screening" defaultChecked={s.call_screening} hint="Recommended. Stops your voicemail counting as an answered call." />
      </div>
    </Form>
  );
}

export function ClaimNumber() {
  return (
    <ActionForm action={claimNumber} className="flex flex-col items-start gap-3">
      <SubmitButton pendingLabel="Finding a number…">Get my number</SubmitButton>
    </ActionForm>
  );
}

export function InviteForm() {
  const [state, run] = useActionState<InviteState, FormData>(inviteMember, {});
  const [copied, setCopied] = useState(false);
  return (
    <form action={run} noValidate className="space-y-3 border-t border-line p-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <Plain.Input label="Colleague's email" name="email" type="email" error={state.errors?.email} />
        <Plain.Select label="Role" name="role" defaultValue="member"><option value="member">Member</option><option value="admin">Admin</option></Plain.Select>
        <SubmitButton pendingLabel="Creating…">Create invite</SubmitButton>
      </div>
      <FormMessage state={state} />
      {state.link && (
        <div className="flex gap-2">
          <input readOnly value={state.link} aria-label="Invite link" className="field h-9" onFocus={(e) => e.target.select()} />
          <Button type="button" variant="secondary" onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopied(true))}><Copy aria-hidden />{copied ? "Copied" : "Copy"}</Button>
        </div>
      )}
    </form>
  );
}

export function RemoveMember({ id, name }: { id: string; name: string }) {
  return <ActionButton variant="danger" size="sm" action={() => removeMember(id)} confirm={`Remove ${name}?`}>Remove</ActionButton>;
}
