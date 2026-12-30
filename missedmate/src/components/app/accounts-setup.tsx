import { has } from "@/lib/server/env";
import { SetupNotice } from "./setup-notice";

export function AccountsSetup() {
  if (has.supabase()) return null;
  return (
    <SetupNotice title="Accounts are not connected yet" className="mb-6">
      <p>Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>.env.local</code>, then restart. In the meantime, <a className="underline" href="/demo">try the demo</a>.</p>
    </SetupNotice>
  );
}
