import { cn } from "@/lib/utils";

const tones = {
  neutral: "border-line-strong text-muted",
  accent: "border-accent/40 bg-accent-soft text-[#8cc0ff]",
  good: "border-good/30 bg-good/10 text-good",
  warn: "border-warn/30 bg-warn/10 text-warn",
  bad: "border-bad/35 bg-bad/10 text-bad",
};
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", className, ...p }: React.ComponentProps<"span"> & { tone?: Tone }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium capitalize", tones[tone], className)} {...p} />;
}
