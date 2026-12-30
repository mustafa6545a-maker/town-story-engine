import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";

const links = [["/#how", "How it works"], ["/#features", "Features"], ["/#pricing", "Pricing"], ["/#faq", "FAQ"]];

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-raised focus:px-3 focus:py-2">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <Logo />
          <ul className="hidden gap-1 md:flex">
            {links.map(([href, label]) => <li key={href}><Link className="rounded-md px-3 py-2 text-sm text-muted hover:text-fg" href={href}>{label}</Link></li>)}
          </ul>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm"><Link href="/login">Sign in</Link></Button>
            <Button asChild size="sm"><Link href="/signup">Start free</Link></Button>
          </div>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:grid-cols-[2fr_1fr_1fr]">
          <div><Logo /><p className="mt-3 max-w-xs text-sm text-muted">Missed-call recovery and lead management for UK trades.</p></div>
          {[["Product", [...links, ["/demo", "Live demo"]]], ["Account", [["/signup", "Start free"], ["/login", "Sign in"], ["/privacy", "Privacy"], ["/terms", "Terms"]]]].map(([title, items]) => (
            <div key={title as string}>
              <h2 className="text-sm font-semibold">{title as string}</h2>
              <ul className="mt-3 space-y-1">
                {(items as string[][]).map(([href, label]) => (
                  <li key={href}>{href === "/demo"
                    ? <a className="inline-block py-1 text-sm text-muted hover:text-fg" href={href}>{label}</a>
                    : <Link className="inline-block py-1 text-sm text-muted hover:text-fg" href={href}>{label}</Link>}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="border-t border-line px-5 py-5 text-center text-xs text-faint">© {new Date().getFullYear()} MissedMate</p>
      </footer>
    </>
  );
}
