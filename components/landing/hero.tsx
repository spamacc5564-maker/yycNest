import Link from 'next/link'
import { ArrowRight, Car, Dog, TrainFront, Trees } from 'lucide-react'
import { DotMapBackground } from '@/components/brand/dot-map-background'

const stagger = (i: number) => ({ ['--i' as string]: i }) as React.CSSProperties

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-sky">
      <div className="relative z-10 mx-auto grid max-w-6xl gap-12 px-5 pb-24 pt-16 sm:pt-24 lg:grid-cols-[1.15fr_0.85fr] lg:items-start lg:pb-28">
        <div className="flex flex-col gap-6">
          <p
            className="animate-rise inline-flex w-fit items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm font-medium"
            style={stagger(0)}
          >
            <span className="size-2 rounded-full bg-highlight" aria-hidden="true" />
            Built on City of Calgary open data
          </p>
          <h1
            className="animate-rise text-balance font-display text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl"
            style={stagger(1)}
          >
            Find the Calgary community that fits <span className="text-primary">how you live.</span>
          </h1>
          <p className="animate-rise max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground" style={stagger(2)}>
            Describe your life in a sentence. Four AI agents rank all 223 Calgary communities against seven City
            of Calgary open datasets, then explain your top 3 with real numbers.
          </p>
          <div className="animate-rise flex flex-wrap items-center gap-3" style={stagger(3)}>
            <Link
              href="/app/new"
              className="group inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground transition-all hover:-translate-y-0.5 hover:shadow-lg"
            >
              Start a match
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
            <a
              href="#how"
              className="inline-flex h-12 items-center rounded-xl border border-input bg-card px-6 font-semibold transition-colors hover:bg-muted"
            >
              See how it works
            </a>
          </div>
        </div>

        <figure
          className="animate-rise relative rounded-2xl border bg-card p-5 shadow-xl shadow-foreground/5"
          style={stagger(4)}
        >
          <figcaption className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Example of what you can write
          </figcaption>
          <blockquote className="mt-3 font-display text-xl font-semibold leading-snug">
            {'"I have a dog, I take the train downtown and I want to be close to a big park."'}
          </blockquote>
          <div className="mt-5 flex flex-wrap gap-2" aria-label="What YYC Nest picks up">
            {[
              { icon: Dog, label: 'Has a dog' },
              { icon: TrainFront, label: 'Transit commute' },
              { icon: Trees, label: 'Parks matter' },
            ].map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-sm font-medium"
              >
                <Icon className="size-4 text-primary" aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>
          <p className="mt-5 flex items-center gap-2 border-t pt-4 text-sm text-muted-foreground">
            <Car className="size-4" aria-hidden="true" />
            Prefer to drive? Switch the commute and the ranking changes with it.
          </p>
        </figure>
      </div>
      <DotMapBackground className="absolute inset-0" />
    </section>
  )
}
