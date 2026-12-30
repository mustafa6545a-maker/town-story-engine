import type { Metadata } from "next";
import { ConversationList } from "@/components/app/conversation-list";
import { PageHeader } from "@/components/app/page";
import { AutoRefresh } from "@/components/app/refresh";
import { Card } from "@/components/ui/card";
import { requireContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Conversations" };

export default async function Conversations() {
  const ctx = await requireContext();
  return (
    <>
      <AutoRefresh />
      <PageHeader title="Conversations" description="Every text with your customers. Take over any of them at any time." />
      <Card className="overflow-hidden"><ConversationList ctx={ctx} /></Card>
    </>
  );
}
