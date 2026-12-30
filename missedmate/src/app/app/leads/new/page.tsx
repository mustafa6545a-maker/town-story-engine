import type { Metadata } from "next";
import { createLead } from "@/app/actions/leads";
import { LeadForm } from "@/components/app/lead-form";
import { PageHeader } from "@/components/app/page";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Add lead" };

export default function NewLead() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Add a lead" description="For enquiries that came in another way." />
      <Card><LeadForm action={createLead} submit="Add lead" /></Card>
    </div>
  );
}
