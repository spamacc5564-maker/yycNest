import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { DotMapBackground } from '@/components/brand/dot-map-background'

export function FinalCta() {
  return (
    <section className="relative overflow-hidden bg-sky">
      <div className="reveal relative z-10 mx-auto flex max-w-3xl flex-col items-center gap-6 px-5 pb-20 pt-20 text-center sm:pb-28 sm:pt-28">
        <h2 className="text-balance font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
          Your corner of Calgary is in there somewhere.
        </h2>
        <Link
          href="/app/new"
          className="group inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground transition-all hover:-translate-y-0.5 hover:shadow-lg"
        >
          Start a match
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </Link>
      </div>
      <DotMapBackground className="absolute inset-0" />
    </section>
  )
}

export function SiteFooter() {
  return (
    <footer className="bg-ink text-ink-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between">
        <Logo className="text-ink-foreground" />
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <li><a className="text-ink-foreground/80 hover:text-ink-foreground" href="#how">How it works</a></li>
            <li><a className="text-ink-foreground/80 hover:text-ink-foreground" href="#data">The data</a></li>
            <li><Link className="text-ink-foreground/80 hover:text-ink-foreground" href="/auth/login">Sign in</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-background/15">
        <p className="mx-auto max-w-6xl px-5 py-6 text-sm leading-relaxed text-ink-foreground/75">
          Contains data from the City of Calgary Open Data Portal. Informational only, not professional advice.
        </p>
      </div>
    </footer>
  )
}
