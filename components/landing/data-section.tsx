import {
  Dog,
  Dumbbell,
  GraduationCap,
  HeartPulse,
  Info,
  Landmark,
  Library,
  ShieldCheck,
  TrainFront,
  Trees,
  Users,
  type LucideIcon,
} from 'lucide-react'

const FACTORS: { label: string; description: string; icon: LucideIcon }[] = [
  { label: 'Parks', description: 'Park count and hectares of green space', icon: Trees },
  { label: 'Recreation', description: 'City rec centres, pools and arenas', icon: Dumbbell },
  { label: 'Off-leash dog areas', description: 'Designated off-leash parks and trails', icon: Dog },
  { label: 'Schools', description: 'Public and Catholic school locations', icon: GraduationCap },
  { label: 'LRT access', description: 'Distance to the nearest CTrain station', icon: TrainFront },
  { label: 'Attractions', description: 'Distance to the nearest City-listed attraction', icon: Landmark },
  { label: 'Hospitals', description: 'Distance to the nearest public hospital', icon: HeartPulse },
  { label: 'Community centres', description: 'Distance to the nearest community centre', icon: Users },
  { label: 'Libraries', description: 'Distance to the nearest public library branch', icon: Library },
]

const LIMITS = [
  'Assessed values are a City of Calgary tax valuation, not a sale price.',
  'The budget is an estimate, not mortgage approval or financial advice.',
  'Listings come from one realtor feed, so not every home for sale appears.',
  'There is no crime or safety data in the ranking.',
]

export function DataSection() {
  return (
    <section id="data" className="scroll-mt-20 bg-background py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 lg:grid-cols-2">
        <div className="reveal flex flex-col gap-6">
          <p className="text-sm font-normal capitalize tracking-widest text-primary">What we cover</p>
          <h2 className="text-balance font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
            Nine factors, all from City of Calgary open data
          </h2>
          <p className="max-w-lg leading-relaxed text-muted-foreground">
            YYC Nest uses public datasets from the City of Calgary Open Data Portal. You can tell it which of these
            matter most to you.
          </p>
        </div>

        <div className="reveal flex flex-col gap-4 rounded-2xl bg-muted p-6 sm:p-8">
          <h3 className="flex items-center gap-2 font-display text-xl font-bold">
            <ShieldCheck className="size-5 text-success" aria-hidden="true" />
            What it can and cannot tell you
          </h3>
          <ul className="flex flex-col gap-3">
            {LIMITS.map((item) => (
              <li key={item} className="flex gap-3 leading-relaxed">
                <Info className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p className="border-t border-border pt-4 text-sm text-muted-foreground">
            YYC Nest is an independent project and is not affiliated with or run by the City of Calgary.
          </p>
        </div>

        <ul className="reveal grid gap-4 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-3">
          {FACTORS.map(({ label, description, icon: Icon }) => (
            <li key={label} className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10">
                <Icon className="size-5 text-primary" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-semibold text-card-foreground">{label}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
