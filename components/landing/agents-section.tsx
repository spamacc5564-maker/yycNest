'use client'

import { useEffect, useState } from 'react'
import { MatchProgress, MATCH_STEPS } from '@/components/app/new/match-progress'

const AGENTS = [
  { name: 'Profile', body: 'Turns your sentence into structured needs: pets, commute, budget, home type and priorities.' },
  { name: 'Ranking', body: 'Scores all 223 communities against the City of Calgary data using those needs.' },
  { name: 'Narrator', body: 'Writes why each of your top 3 fits, using the actual numbers behind the score.' },
  { name: 'Verifier', body: 'Checks the explanation against the data and flags anything it cannot confirm.' },
]

export function AgentsSection() {
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setActive(MATCH_STEPS.length)
      return
    }
    const id = window.setInterval(() => {
      setActive((n) => (n >= MATCH_STEPS.length ? 0 : n + 1))
    }, 1700)
    return () => window.clearInterval(id)
  }, [])

  return (
    <section id="agents" className="scroll-mt-20 bg-muted py-20 text-foreground sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 lg:grid-cols-2 lg:items-center">
        <div className="flex flex-col gap-8">
          <div className="reveal flex flex-col gap-3">
            <p className="text-sm font-semibold uppercase tracking-widest text-primary">Four AI agents</p>
            <h2 className="text-balance font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
              One writes. Another checks the work.
            </h2>
          </div>
          <ul className="flex flex-col gap-5">
            {AGENTS.map((agent) => (
              <li key={agent.name} className="reveal flex gap-4 border-l-2 border-primary/40 pl-4">
                <div className="flex flex-col gap-1">
                  <h3 className="font-display text-lg font-bold">{agent.name} agent</h3>
                  <p className="leading-relaxed text-muted-foreground">{agent.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="reveal text-foreground" aria-hidden="true">
          <MatchProgress
            activeIndex={active}
            complete={active >= MATCH_STEPS.length}
            title="What you see while it works"
          />
        </div>
      </div>
    </section>
  )
}
