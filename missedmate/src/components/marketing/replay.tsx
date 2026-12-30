"use client";
import { MessageSquare, Pause, PhoneMissed, Play, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const STEPS = [
  { at: "14:02", label: "You miss a call" },
  { at: "14:02", label: "They get a text" },
  { at: "14:04", label: "They reply" },
  { at: "14:05", label: "Details collected" },
  { at: "14:05", label: "Lead is ready" },
];

type Msg = { from: "them" | "us"; text: string; step: number };
const CHAT: Msg[] = [
  { step: 1, from: "us", text: "Sorry we missed your call to Hartley Plumbing. How can we help? Reply with a description of the job." },
  { step: 2, from: "them", text: "Pipe under my sink is leaking" },
  { step: 3, from: "us", text: "Sorry to hear that. Is it leaking right now, and what's your postcode?" },
  { step: 3, from: "them", text: "Yes, still dripping. LS6 3HN" },
];

export function Replay() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setTimeout(() => { setPlaying(false); setStep(STEPS.length - 1); });
      return () => clearTimeout(t);
    }
  }, []);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), step === STEPS.length - 1 ? 4500 : 2200);
    return () => clearTimeout(t);
  }, [step, playing]);

  return (
    <figure className="card overflow-hidden shadow-2xl shadow-black/50">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <ol className="flex flex-1 gap-1" aria-label="Replay steps">
          {STEPS.map((s, i) => (
            <li key={s.label} className="flex-1">
              <button type="button" onClick={() => { setStep(i); setPlaying(false); }} aria-current={i === step ? "step" : undefined} className="group block w-full cursor-pointer py-2 text-left">
                <span className={cn("block h-0.5 rounded-full transition-colors", i <= step ? "bg-accent" : "bg-line-strong group-hover:bg-faint")} />
                <span className={cn("mt-2 hidden text-xs md:block", i === step ? "text-fg" : "text-faint")}><span className="font-mono">{s.at}</span> {s.label}</span>
                <span className="sr-only md:hidden">{s.label}</span>
              </button>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setPlaying((p) => !p)} className="grid size-9 cursor-pointer place-items-center rounded-md text-muted hover:bg-hover hover:text-fg" aria-label={playing ? "Pause replay" : "Play replay"}>
          {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
        </button>
      </div>

      <p className="border-b border-line px-4 py-2 text-sm md:hidden" aria-live="polite"><span className="font-mono text-faint">{STEPS[step].at}</span> {STEPS[step].label}</p>

      <div className="grid md:grid-cols-[1.15fr_1fr]">
        <div className="flex h-80 flex-col justify-end gap-2 overflow-hidden p-4">
          <div className="flex items-center gap-2 self-center rounded-full border border-bad/30 bg-bad/10 px-3 py-1 text-xs text-bad">
            <PhoneMissed aria-hidden className="size-3.5" /> Missed call · 07700 900412
          </div>
          {CHAT.filter((m) => m.step <= step).map((m) => (
            <p key={m.text} className={cn("max-w-[85%] animate-rise rounded-lg px-3 py-2 text-sm leading-snug", m.from === "us" ? "self-end bg-accent-strong text-white" : "self-start bg-raised")}>{m.text}</p>
          ))}
          {step === 0 && <p className="flex items-center justify-center gap-2 py-10 text-sm text-faint"><MessageSquare aria-hidden className="size-4" /> Waiting to text back…</p>}
        </div>
        <div className="border-t border-line bg-bg/60 p-4 md:border-l md:border-t-0">
          <div className="flex items-center gap-2 text-sm font-medium"><UserRound aria-hidden className="size-4 text-faint" /> Lead record</div>
          <dl className="mt-3 divide-y divide-line text-sm">
            {[
              ["Phone", step >= 0 ? "07700 900412" : ""],
              ["Job", step >= 2 ? "Leak under kitchen sink" : ""],
              ["Postcode", step >= 3 ? "LS6 3HN" : ""],
              ["Urgency", step >= 3 ? "High: active leak" : ""],
              ["Status", step >= 4 ? "Qualified, call them back" : "New"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2.5">
                <dt className="text-muted">{k}</dt>
                <dd className={cn("text-right", !v && "text-faint")}>{v || "—"}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <figcaption className="border-t border-line px-4 py-2 text-xs text-faint">Illustrative example with a fictional business and customer.</figcaption>
    </figure>
  );
}
