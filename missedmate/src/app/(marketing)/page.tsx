import { ArrowRight, BellRing, CalendarClock, Camera, Car, Check, ChevronDown, Hammer, Home, Inbox, MessagesSquare, PhoneForwarded, SprayCan, Wrench, Zap } from "lucide-react";
import Link from "next/link";
import { Replay } from "@/components/marketing/replay";
import { Button } from "@/components/ui/button";
import { PLANS, TRIAL_DAYS, TRIAL_SMS_LIMIT } from "@/lib/domain/plans";

const steps = [
  ["Point your calls at MissedMate", "You get a MissedMate number. It rings your phone as normal, or catches the calls your phone passes on when you don't answer."],
  ["We text back the ones you miss", "The caller gets your message straight away and can reply with the job. The AI receptionist asks for the postcode and other details."],
  ["You pick up a ready-made lead", "See the job, postcode and urgency in one place. Call back, quote and book when you're off the ladder."],
];
const features = [
  [PhoneForwarded, "Real missed-call detection", "A call only counts as missed when nobody picked it up. Voicemail is screened out, so answered customers don't get a text."],
  [MessagesSquare, "AI receptionist you control", "Asks questions suited to your trade. It never gives prices or confirms bookings, and you can take over any chat."],
  [Inbox, "A simple lead pipeline", "New, contacted, qualified, quoted, booked, completed or lost, with notes, search and CSV export."],
  [BellRing, "Polite follow-ups", "Nudge a quiet customer once, remind yourself about untouched leads and chase quotes. STOP always means stop."],
  [Camera, "Job photos by secure link", "UK numbers usually can't receive picture messages, so customers add photos through a private upload page."],
  [CalendarClock, "Booking requests", "Customers ask for a time. You accept, decline or suggest another. Nothing is confirmed until you say so."],
] as const;
const trades = [[Wrench, "Plumbers"], [Zap, "Electricians"], [Hammer, "Builders"], [Home, "Roofers"], [Car, "Mechanics"], [SprayCan, "Cleaning companies"]] as const;
const faqs = [
  ["Will customers who reach me still get a text?", "No. A text is only sent when the call was not answered. When we ring your phone for you, you press a key to accept, so your voicemail picking up doesn't count."],
  ["Do I have to change my number?", "You get a MissedMate number. Either advertise it, or keep your current number and set your phone to divert unanswered calls to it. Your mobile network may charge for diverted calls."],
  ["Can it text callers on landlines?", "Automatic texts go to UK mobile numbers only. Missed calls from other numbers still appear as leads for you to ring back."],
  ["Will the AI promise things on my behalf?", "It is instructed never to quote prices, confirm bookings or say when someone will arrive, and replies are checked before sending. Automated checks can't catch everything, so you can read every conversation and take over at any time."],
  ["What about opt-outs and privacy?", "Customers can reply STOP at any time and receive no further texts. Each business only sees its own data. You remain responsible for how you contact your customers under UK data protection and electronic marketing rules."],
  ["What happens after the free trial?", `The ${TRIAL_DAYS}-day trial includes up to ${TRIAL_SMS_LIMIT} texts. After it ends, automatic texts pause until you choose a plan. Your leads stay available.`],
];
const h2 = "text-2xl font-semibold tracking-tight sm:text-3xl";
const wrap = "mx-auto max-w-6xl px-5 py-20";

export default function Landing() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <div aria-hidden className="pointer-events-none absolute inset-0 [background-image:linear-gradient(var(--color-line)_1px,transparent_1px),linear-gradient(90deg,var(--color-line)_1px,transparent_1px)] [background-size:56px_56px] opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
        <div className="relative mx-auto max-w-6xl px-5 pb-20 pt-16 sm:pt-24">
          <h1 className="mx-auto max-w-3xl text-balance text-center text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">Every missed call is a customer you could lose.</h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-center text-lg text-muted">When you&apos;re under a sink or up on a roof, MissedMate texts the caller back, collects the job details and has a lead waiting when you&apos;re free.</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg"><Link href="/signup">Start free <ArrowRight aria-hidden /></Link></Button>
            <Button asChild size="lg" variant="secondary"><Link href="#how">See how it works</Link></Button>
          </div>
          <p className="mt-4 text-center text-sm text-faint">{TRIAL_DAYS}-day free trial. Or <a className="text-muted underline underline-offset-4 hover:text-fg" href="/demo">explore the demo</a> without signing up.</p>
          <div className="mx-auto mt-14 max-w-4xl"><Replay /></div>
        </div>
      </section>

      <section id="how" className={wrap}>
        <h2 className={h2}>How it works</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {steps.map(([title, body], i) => (
            <li key={title} className="border-t border-line-strong pt-5">
              <span className="font-mono text-sm text-accent">0{i + 1}</span>
              <h3 className="mt-2 font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="features" className="border-y border-line bg-surface">
        <div className={wrap}>
          <h2 className={h2}>Built around the call you couldn&apos;t take</h2>
          <ul className="mt-10 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([Icon, title, body]) => (
              <li key={title} className="bg-surface p-6">
                <Icon aria-hidden className="size-5 text-accent" />
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={wrap}>
        <h2 className={h2}>For people who work with their hands</h2>
        <p className="mt-3 max-w-xl text-muted">The questions adapt to your trade, from leaks and fuse boards to makes and models.</p>
        <ul className="mt-8 flex flex-wrap gap-3">
          {trades.map(([Icon, name]) => <li key={name} className="flex items-center gap-2 rounded-md border border-line bg-surface px-4 py-3 text-sm"><Icon aria-hidden className="size-4 text-faint" />{name}</li>)}
        </ul>
      </section>

      <section id="pricing" className="border-y border-line bg-surface">
        <div className={wrap}>
          <h2 className={h2}>Simple monthly pricing</h2>
          <p className="mt-3 text-muted">Prices in pounds, per business. Cancel any time.</p>
          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            {Object.values(PLANS).map((plan) => {
              const main = plan.id === "professional";
              return (
                <article key={plan.id} className={`flex flex-col rounded-lg border bg-bg p-6 ${main ? "border-accent" : "border-line"}`}>
                  <h3 className="font-semibold">{plan.name}{main && <span className="ml-2 text-xs font-normal text-accent">Includes AI</span>}</h3>
                  <p className="mt-3"><span className="text-4xl font-semibold tracking-tight">£{plan.priceGbp}</span><span className="text-muted"> / month</span></p>
                  <p className="mt-3 text-sm text-muted">{plan.blurb}</p>
                  <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                    {plan.features.map((f) => <li key={f} className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />{f}</li>)}
                  </ul>
                  <Button asChild className="mt-8" variant={main ? "primary" : "secondary"}><Link href="/signup">Start free trial</Link></Button>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl px-5 py-20">
        <h2 className={h2}>Questions</h2>
        <div className="mt-8 divide-y divide-line border-y border-line">
          {faqs.map(([q, a]) => (
            <details key={q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium">{q}<ChevronDown aria-hidden className="size-4 shrink-0 text-faint transition-transform group-open:rotate-180" /></summary>
              <p className="pb-5 text-sm leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-20 text-center">
          <h2 className={h2}>Stop losing customers because you couldn&apos;t answer your phone.</h2>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg"><Link href="/signup">Start free</Link></Button>
            <Button asChild size="lg" variant="secondary"><a href="/demo">Explore the demo</a></Button>
          </div>
        </div>
      </section>
    </>
  );
}
