import { House, MapPin, MessageSquareText, Search } from 'lucide-react'

const STEPS = [
  {
    title: 'Describe your life',
    body: 'A sentence about how you live, whether you have a dog, how you commute, and optionally a down payment and home type.',
    icon: MessageSquareText,
  },
  {
    title: 'Get your top 3',
    body: 'Every one of 223 communities is scored. The top 3 come with a headline, the reasons, the real numbers and the trade-off.',
    icon: Search,
  },
  {
    title: 'Go deeper',
    body: 'See current listings within your budget from one realtor feed, check a specific address, or answer follow-up questions to re-rank.',
    icon: House,
  },
]

export function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-20 bg-background py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-5">
        <div className="reveal flex max-w-2xl flex-col gap-3">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">How it works</p>
          <h2 className="text-balance font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
            From a sentence to a shortlist of three, with the receipts.
          </h2>
        </div>
        <ol className="mt-14 grid gap-6 md:grid-cols-3">
          {STEPS.map((step, index) => {
            const Icon = step.icon
            return (
              <li
                key={step.title}
                className="reveal group relative flex flex-col gap-4 rounded-2xl border bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-foreground/30 hover:shadow-lg"
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="size-6" aria-hidden="true" />
                  </span>
                  <span className="font-display text-sm font-bold text-muted-foreground">Step {index + 1}</span>
                </div>
                <h3 className="font-display text-xl font-bold">{step.title}</h3>
                <p className="leading-relaxed text-muted-foreground">{step.body}</p>
              </li>
            )
          })}
        </ol>
        <p className="reveal mt-8 flex items-start gap-2 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          Every match is saved to your account so you can come back to it later.
        </p>
      </div>
    </section>
  )
}
