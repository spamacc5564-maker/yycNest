"use client"

import { useState, type FormEvent } from "react"
import { CheckCircle2, Clock, HeartHandshake, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"

const POINTS = [
  { icon: Clock, text: "Narrow a buyer's search to a few communities before any home tours." },
  { icon: ShieldCheck, text: "Every pick comes with real numbers, checked against City open data." },
  { icon: HeartHandshake, text: "Show buyers you listened to how they live, not only what they can spend." },
]

export function ForRealtors() {
  const [email, setEmail] = useState("")
  const [website, setWebsite] = useState("") // hidden field: real people leave it empty
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [joined, setJoined] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter a valid email, like name@brokerage.ca.")
      return
    }
    setError(null)
    setSending(true)
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error || "Something went wrong. Please try again.")
      setJoined(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    } finally {
      setSending(false)
    }
  }

  return (
    <section id="for-realtors" aria-labelledby="realtors-title" className="scroll-mt-20 pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-10 rounded-3xl bg-primary p-8 text-primary-foreground sm:p-12 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <p className="text-sm font-semibold text-highlight">For realtors</p>
            <h2 id="realtors-title" className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Help your buyers choose where to live.
            </h2>
            <p className="leading-relaxed text-primary-foreground/85">
              YYC Nest turns a buyer&apos;s lifestyle and down payment into a ranked, verified shortlist of
              Calgary communities, with typical assessed values and current listings within their budget.
            </p>
            <ul className="mt-2 flex flex-col gap-3">
              {POINTS.map((p) => (
                <li key={p.text} className="flex gap-3 text-sm leading-relaxed">
                  <p.icon className="mt-0.5 size-4 shrink-0 text-highlight" aria-hidden="true" />
                  {p.text}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col justify-center rounded-2xl bg-background p-6 text-foreground shadow-lg">
            {joined ? (
              <div role="status" className="flex flex-col items-start gap-3">
                <CheckCircle2 className="size-8 text-success" aria-hidden="true" />
                <h3 className="text-lg font-semibold">{"You're on the list"}</h3>
                <p className="text-sm text-muted-foreground">We will email {email} when realtor access opens.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
                <h3 className="text-lg font-semibold">Request realtor access</h3>
                <Field data-invalid={!!error || undefined}>
                  <FieldLabel htmlFor="waitlist-email">Email</FieldLabel>
                  <Input
                    id="waitlist-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@brokerage.ca"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={!!error || undefined}
                    className="h-10"
                  />
                  {error && <FieldError>{error}</FieldError>}
                </Field>
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="waitlist-website">Website</label>
                  <input id="waitlist-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                </div>
                <Button type="submit" size="lg" className="h-10" disabled={sending}>
                  {sending ? "Sending…" : "Join the list"}
                </Button>
                <p className="text-xs text-muted-foreground">We only use your email to tell you when realtor access opens.</p>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
