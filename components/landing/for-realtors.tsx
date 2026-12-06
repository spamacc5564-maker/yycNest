'use client'

import { useState } from 'react'
import { Check, LoaderCircle, Mail, TriangleAlert } from 'lucide-react'

type Status = 'idle' | 'loading' | 'success' | 'error'

export function ForRealtors() {
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setStatus('loading')
    setError(null)
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, website }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(data?.error ?? 'Something went wrong. Please try again.')
      }
      setStatus('success')
      setEmail('')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    }
  }

  return (
    <section id="realtors" className="scroll-mt-20 bg-accent py-20 sm:py-24">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="reveal flex max-w-xl flex-col gap-3">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">For realtors</p>
          <h2 className="text-balance font-display text-4xl font-extrabold tracking-tight">
            Help your buyers choose where to live.
          </h2>
          <p className="leading-relaxed text-muted-foreground">
            YYC Nest turns a buyer&apos;s lifestyle and down payment into a ranked, verified shortlist of Calgary
            communities, with typical assessed values and current listings within their budget. Join the list and
            we will email you when realtor access opens.
          </p>
        </div>

        <form onSubmit={onSubmit} className="reveal flex w-full max-w-md flex-col gap-3" noValidate>
          <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
            <label htmlFor="realtor-website">Website</label>
            <input
              id="realtor-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>
          <label htmlFor="realtor-email" className="text-sm font-semibold">
            Work email
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                id="realtor-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@brokerage.ca"
                className="h-12 w-full rounded-xl border border-input bg-card pl-10 pr-3 text-base outline-none transition-shadow focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              />
            </div>
            <button
              type="submit"
              disabled={status === 'loading' || !email}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground transition-all hover:-translate-y-0.5 hover:shadow-md disabled:pointer-events-none disabled:opacity-60"
            >
              {status === 'loading' && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
              Join waitlist
            </button>
          </div>
          <div aria-live="polite" className="min-h-6 text-sm">
            {status === 'success' && (
              <p className="flex items-center gap-2 font-medium text-success">
                <Check className="size-4" aria-hidden="true" />
                {"You're on the list. Thanks!"}
              </p>
            )}
            {status === 'error' && error && (
              <p className="flex items-center gap-2 font-medium text-destructive">
                <TriangleAlert className="size-4" aria-hidden="true" />
                {error}
              </p>
            )}
          </div>
        </form>
      </div>
    </section>
  )
}

export default ForRealtors
