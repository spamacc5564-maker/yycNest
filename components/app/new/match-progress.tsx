import { BadgeCheck, Check, Database, ListOrdered, MessageSquareText, UserRound } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type MatchStepName = 'Data' | 'Profile' | 'Ranking' | 'Narrator' | 'Verifier'

export const MATCH_STEPS: { name: MatchStepName; detail: string; icon: LucideIcon }[] = [
  { name: 'Data', detail: 'Loading seven City of Calgary open datasets', icon: Database },
  { name: 'Profile', detail: 'Profile agent reads how you live', icon: UserRound },
  { name: 'Ranking', detail: 'Ranking agent scores 223 communities', icon: ListOrdered },
  { name: 'Narrator', detail: 'Narrator agent explains the top 3', icon: MessageSquareText },
  { name: 'Verifier', detail: 'Verifier agent checks every number', icon: BadgeCheck },
]

/**
 * Presentational five-step progress for the match loading state.
 * `activeIndex` is the step currently running (0-4). Pass `complete` once the response arrives.
 */
export function MatchProgress({
  activeIndex,
  complete = false,
  className,
  title = 'Finding your community',
}: {
  activeIndex: number
  complete?: boolean
  className?: string
  title?: string
}) {
  const current = complete ? MATCH_STEPS.length : Math.max(0, Math.min(activeIndex, MATCH_STEPS.length - 1))
  const percent = complete ? 100 : Math.round(((current + 0.5) / MATCH_STEPS.length) * 100)

  return (
    <section
      aria-label={title}
      className={cn('rounded-2xl border bg-card p-5 shadow-sm sm:p-6', className)}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-lg font-bold tracking-tight">{title}</h2>
        <span className="font-mono text-sm tabular-nums text-muted-foreground">{percent}%</span>
      </div>

      <div
        className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="Match progress"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>

      <ol className="mt-5 flex flex-col gap-1">
        {MATCH_STEPS.map((step, index) => {
          const state = index < current ? 'done' : index === current ? 'active' : 'pending'
          const Icon = step.icon
          return (
            <li
              key={step.name}
              aria-current={state === 'active' ? 'step' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-300',
                state === 'active' && 'bg-accent',
              )}
            >
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-300',
                  state === 'done' && 'border-success bg-success text-success-foreground',
                  state === 'active' && 'animate-pulse-ring border-primary bg-primary text-primary-foreground',
                  state === 'pending' && 'border-border bg-card text-muted-foreground',
                )}
              >
                {state === 'done' ? <Check className="size-4" /> : <Icon className="size-4" />}
              </span>
              <span className="flex min-w-0 flex-col">
                <span
                  className={cn(
                    'text-sm font-semibold',
                    state === 'pending' ? 'text-muted-foreground' : 'text-foreground',
                  )}
                >
                  {step.name}
                  <span className="sr-only">
                    {state === 'done' ? ' (done)' : state === 'active' ? ' (in progress)' : ' (waiting)'}
                  </span>
                </span>
                <span className="truncate text-sm text-muted-foreground">{step.detail}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
