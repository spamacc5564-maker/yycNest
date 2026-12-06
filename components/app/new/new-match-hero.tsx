import { DotMapBackground } from '@/components/brand/dot-map-background'
import { cn } from '@/lib/utils'

/** Decorative header band for /app/new. Put the form card below it with a negative top margin. */
export function NewMatchHero({
  className,
  eyebrow = 'New match',
  title = 'Tell us how you live.',
  description = 'Write it the way you would tell a friend. Four AI agents rank 223 Calgary communities against seven City of Calgary open datasets and explain the top 3 with real numbers.',
}: {
  className?: string
  eyebrow?: string
  title?: string
  description?: string
}) {
  return (
    <header className={cn('relative overflow-hidden rounded-3xl bg-sky', className)}>
      <div className="relative z-10 flex flex-col gap-3 px-6 pb-40 pt-10 sm:px-10 sm:pt-14">
        <p className="animate-rise text-sm font-semibold uppercase tracking-widest text-primary" style={{ ['--i' as string]: 0 }}>
          {eyebrow}
        </p>
        <h1
          className="animate-rise max-w-2xl text-balance font-display text-4xl font-extrabold tracking-tight sm:text-5xl"
          style={{ ['--i' as string]: 1 }}
        >
          {title}
        </h1>
        <p
          className="animate-rise max-w-xl text-pretty leading-relaxed text-muted-foreground"
          style={{ ['--i' as string]: 2 }}
        >
          {description}
        </p>
      </div>
      <DotMapBackground className="absolute inset-0" />
    </header>
  )
}
