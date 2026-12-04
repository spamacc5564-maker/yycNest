"use client"

import { useState, type FormEvent } from "react"
import { CheckCircle2, Info, TriangleAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Reason = { tone: "good" | "warn" | "info"; text: string }
type Found = {
  status: "found"
  address: string
  community: string
  kindLabel: string
  yearBuilt: number | null
  rollYear: number | null
  units: number
  value: { min: number; max: number; median: number }
  fit: {
    lifestyle: string
    score: number
    rankAll: number
    ofAll: number
    rankEligible: number | null
    ofEligible: number | null
    ceiling: number | null
    withinBudget: boolean | null
  } | null
  reasons: Reason[]
}
type Reply =
  | Found
  | { status: "notfound"; message: string }
  | { status: "choose"; addresses: string[] }

const money = (n: number) => "$" + Math.round(n).toLocaleString("en-CA")

export function AddressCheck({ weights, ceiling, homeType }: { weights: Record<string, number>; ceiling: number | null; homeType: string }) {
  const [address, setAddress] = useState("")
  const [loading, setLoading] = useState(false)
  const [reply, setReply] = useState<Reply | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function check(value: string) {
    if (value.trim().length < 4) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/address", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: value, weights, ceiling, homeType }),
      })
      const json = await res.json().catch(() => null)
      if (!json || !res.ok || !json.ok) throw new Error(json?.error || "We couldn't check that address right now.")
      setReply(json as Reply)
    } catch (e) {
      setReply(null)
      setError(e instanceof Error ? e.message : "We couldn't check that address right now.")
    } finally {
      setLoading(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    check(address)
  }

  const icon = (tone: Reason["tone"]) =>
    tone === "good" ? (
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
    ) : tone === "warn" ? (
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-highlight" aria-hidden="true" />
    ) : (
      <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    )

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="e.g. 15 Deermeade Place SE"
          aria-label="Home address in Calgary"
          maxLength={120}
        />
        <Button type="submit" disabled={loading || address.trim().length < 4}>
          {loading ? "Checking…" : "Check this address"}
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}

      {reply?.status === "notfound" && <p className="text-sm text-muted-foreground">{reply.message}</p>}

      {reply?.status === "choose" && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">More than one address matches. Pick one:</p>
          <div className="flex flex-wrap gap-2">
            {reply.addresses.map((a) => (
              <Button
                key={a}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setAddress(a)
                  check(a)
                }}
              >
                {a}
              </Button>
            ))}
          </div>
        </div>
      )}

      {reply?.status === "found" && (
        <div className="flex flex-col gap-3 rounded-lg border p-4 text-sm">
          <div>
            <p className="text-base font-semibold">{reply.address}</p>
            <p className="text-muted-foreground">
              {reply.community} · {reply.kindLabel}
              {reply.yearBuilt ? ` · built ${reply.yearBuilt}` : ""}
            </p>
          </div>
          <p>
            <span className="font-semibold">
              {reply.units > 1 ? `${money(reply.value.min)} to ${money(reply.value.max)} across ${reply.units} units` : money(reply.value.median)}
            </span>{" "}
            <span className="text-muted-foreground">City assessed value{reply.rollYear ? ` (${reply.rollYear})` : ""}</span>
          </p>
          {reply.fit && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-primary text-primary-foreground">{reply.fit.lifestyle} for your priorities</Badge>
              {reply.fit.withinBudget != null && (
                <Badge variant="secondary">{reply.fit.withinBudget ? "Within your budget estimate" : "Above your budget estimate"}</Badge>
              )}
              <span className="text-xs text-muted-foreground">
                {reply.community} ranks #{reply.fit.rankAll} of {reply.fit.ofAll} communities
                {reply.fit.rankEligible ? `, and #${reply.fit.rankEligible} of ${reply.fit.ofEligible} that fit your budget and home type` : ""}.
              </span>
            </div>
          )}
          <ul className="flex flex-col gap-2">
            {reply.reasons.map((r, i) => (
              <li key={i} className="flex items-start gap-2">
                {icon(r.tone)}
                <span>{r.text}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            The assessed value is the City&apos;s tax valuation, not a sale price or appraisal. This compares the community with the priorities you gave us. It does not inspect the home.
          </p>
        </div>
      )}
    </div>
  )
}
