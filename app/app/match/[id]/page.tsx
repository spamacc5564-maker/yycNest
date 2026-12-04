"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { BadgeCheck, Building, Building2, Dog, Dumbbell, GraduationCap, HeartPulse, House, Info, Landmark, Library, TrainFront, Trees, TriangleAlert, Users, type LucideIcon } from "lucide-react"
import { AddressCheck } from "@/components/app/address-check"
import { ListingsPanel } from "@/components/app/listings-panel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDate, getReport, saveReport, type MatchResponse, type MatchResult, type SavedReport } from "@/lib/match-types"

type Median = MatchResponse["city_median"]

// Distance rows for the four Community Services facility types. A row shows whenever the data has a value.
const FACILITY_ROWS: { key: string; icon: LucideIcon; fallback: string }[] = [
  { key: "attraction", icon: Landmark, fallback: "the nearest attraction" },
  { key: "hospital", icon: HeartPulse, fallback: "the nearest hospital" },
  { key: "community_centre", icon: Users, fallback: "the nearest community centre" },
  { key: "library", icon: Library, fallback: "the nearest library" },
]

const HOME_ROWS: { key: string; label: string; icon: LucideIcon }[] = [
  { key: "detached", label: "Detached", icon: House },
  { key: "attached", label: "Townhouse, duplex or fourplex", icon: Building },
  { key: "condo", label: "Condo apartment", icon: Building2 },
]
const money = (n: number) => "$" + Math.round(n).toLocaleString("en-CA")

function facts(r: MatchResult, m: Median): { icon: LucideIcon; label: string; median: string }[] {
  const nearestRows = FACILITY_ROWS.flatMap((f) => {
    const n = r.metrics.nearest?.[f.key]
    if (!n || n.km == null) return []
    const med = m["km_to_nearest_" + f.key]
    return [{ icon: f.icon, label: `${n.km} km to ${n.name || f.fallback}`, median: med != null ? `City median ${med} km` : "" }]
  })
  return [
    { icon: Trees, label: `${r.metrics.parks} parks`, median: `City median ${m.park_count}` },
    { icon: Dumbbell, label: `${r.metrics.recreation_facilities} rec ${r.metrics.recreation_facilities === 1 ? "facility" : "facilities"}`, median: `City median ${m.rec_facility_count}` },
    { icon: Dog, label: `${r.metrics.off_leash_areas} off-leash ${r.metrics.off_leash_areas === 1 ? "area" : "areas"}`, median: `City median ${m.offleash_count}` },
    { icon: GraduationCap, label: `${r.metrics.schools} ${r.metrics.schools === 1 ? "school" : "schools"}`, median: `City median ${m.school_count}` },
    { icon: TrainFront, label: `${r.metrics.km_to_nearest_lrt} km to LRT`, median: `City median ${m.km_to_nearest_lrt} km` },
    ...nearestRows,
  ]
}

export default function MatchResultsPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const [report, setReport] = useState<SavedReport | null | undefined>(undefined)
  const [rerunning, setRerunning] = useState<string | null>(null)
  const [rerunError, setRerunError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    getReport(params.id)
      .then((r) => {
        if (!cancelled) setReport(r ?? null)
      })
      .catch(() => {
        if (!cancelled) setReport(null)
      })
    return () => {
      cancelled = true
    }
  }, [params.id])

  if (report === undefined) {
    return <p className="text-muted-foreground">Loading your report…</p>
  }

  if (report === null) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
        <h1 className="text-xl font-semibold">We couldn&apos;t find that report</h1>
        <p className="text-muted-foreground">It may have been deleted, or it belongs to a different account.</p>
        <Button render={<Link href="/app/new" />} nativeButton={false}>Start a new match</Button>
      </div>
    )
  }

  const { response } = report

  // "Yes, add this": run the same match again with one more priority, then open the new report.
  async function rerun(f: { key: string; label: string }) {
    if (!report) return
    setRerunning(f.key)
    setRerunError(null)
    const text = report.inputText + " Also important to me: " + f.label + "."
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          hasDog: report.hasDog,
          commute: report.commute,
          downPayment: report.response.budget?.down_payment ?? undefined,
          homeType: report.response.budget?.home_type,
        }),
      })
      const data = (await res.json().catch(() => null)) as MatchResponse | null
      if (!data || !res.ok || !data.ok) throw new Error(data?.error || "Something went wrong.")
      const id = await saveReport({ inputText: text, hasDog: report.hasDog, commute: report.commute, response: data })
      router.push(`/app/match/${id}`)
    } catch (e) {
      setRerunning(null)
      setRerunError(e instanceof Error ? e.message : "Something went wrong.")
    }
  }
  const top = response.results ?? []
  const budget = response.budget
  const ceiling = budget?.ceiling ?? null
  const understood: string[] = []
  if (report.hasDog || response.profile?.has_dog) understood.push("Dog")
  if (response.profile?.has_kids) understood.push("Kids")
  if (response.profile?.plans_kids) {
    const yrs = response.profile.kids_in_years
    understood.push(yrs ? `Planning kids in about ${yrs} years` : "Planning kids")
  }
  if (response.profile?.commute_mode === "drive") understood.push("Drives")
  if (response.profile?.commute_mode === "transit") understood.push("Takes transit")
  if (budget?.down_payment) understood.push(`Down payment ${money(budget.down_payment)}`)
  const homeLabel = HOME_ROWS.find((h) => h.key === budget?.home_type)?.label
  // "Any" shows all three home types; a chosen type shows only that one.
  const shownHomes = budget && budget.home_type !== "any" ? HOME_ROWS.filter((h) => h.key === budget.home_type) : HOME_ROWS
  if (homeLabel) understood.push(homeLabel)

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{formatDate(report.createdAt)}</span>
          <span aria-hidden="true">·</span>
          <span>{report.hasDog ? "Dog owner" : "No dog"}</span>
          <span aria-hidden="true">·</span>
          <span>{report.commute === "drive" ? "Drives" : "Takes transit"}</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">Your top {top.length} Calgary communities</h1>
        <p className="max-w-3xl text-pretty text-muted-foreground">
          <span className="font-medium text-foreground">You said:</span> &ldquo;{report.inputText}&rdquo;
        </p>
        {response.profile?.summary && <p className="max-w-3xl text-pretty text-muted-foreground">{response.profile.summary}</p>}
        {understood.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">What we understood:</span>
            {understood.map((u) => (
              <Badge key={u} variant="secondary">
                {u}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {budget && ceiling != null && budget.down_payment != null && (
        <div className="rounded-lg border bg-background p-4 text-sm">
          <p className="font-medium">Budget estimate</p>
          <p className="mt-1 text-muted-foreground">
            A {money(budget.down_payment)} down payment allows a purchase price of up to about {money(ceiling)} under the minimum down payment rule (5% of the first $500,000, 10% of the part up to $1.5 million, and 20% at $1.5 million and above).
            {budget.ceiling_with_closing != null && ` If closing costs of about 2% also come out of the same savings, the ceiling is about ${money(budget.ceiling_with_closing)}.`}{" "}
            {budget.applied ? `Only the ${budget.eligible_count} communities whose typical assessed value is at or under ${money(ceiling)} were ranked.` : budget.note}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">An estimate only, not mortgage approval or financial advice. Ask a lender or advisor.</p>
        </div>
      )}

      {response.verified ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <BadgeCheck className="size-4 text-success" aria-hidden="true" />
          The Verifier agent checked every number in these explanations against City data.
        </p>
      ) : (
        <div className="flex items-start gap-2 rounded-lg border border-highlight bg-background p-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-highlight" aria-hidden="true" />
          <div>
            <p className="font-medium">Some claims could not be fully verified</p>
            <ul className="mt-1 list-disc pl-5 text-muted-foreground">
              {(response.verifier_issues ?? []).map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <ol className="grid gap-6 lg:grid-cols-3">
        {top.map((r) => (
          <li key={r.community}>
            <Card className="h-full">
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <Badge className="w-fit bg-highlight text-highlight-foreground">#{r.rank} match</Badge>
                    <CardTitle className="mt-2 text-xl">{r.community}</CardTitle>
                    <CardDescription>{r.headline}</CardDescription>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-3xl font-semibold text-primary tabular-nums">{Math.round(r.score)}</span>
                    <span className="text-xs text-muted-foreground">match score</span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <span className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Match score ${Math.round(r.score)} out of 100`}>
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, r.score))}%` }} />
                </span>
                <p className="text-sm text-pretty">{r.why}</p>
                <ul className="flex flex-col gap-2" aria-label="Real numbers">
                  {facts(r, response.city_median).map((f) => (
                    <li key={f.label} className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
                      <span className="flex items-center gap-2">
                        <f.icon className="size-4 text-success" aria-hidden="true" />
                        {f.label}
                      </span>
                      <span className="text-xs text-muted-foreground">{f.median}</span>
                    </li>
                  ))}
                </ul>
                {r.metrics.values && (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm font-medium">Typical assessed value</p>
                    <ul className="flex flex-col gap-2">
                      {shownHomes.map((h) => {
                        const v = r.metrics.values?.[h.key]
                        const ok = v != null && v.median != null && v.count >= 5
                        const within = ok && ceiling != null && (v.median as number) <= ceiling
                        return (
                          <li key={h.key} className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
                            <span className="flex items-center gap-2">
                              <h.icon className="size-4 text-success" aria-hidden="true" />
                              {h.label}
                            </span>
                            <span className="text-right text-xs">
                              {ok ? (
                                <>
                                  <span className="font-medium text-foreground">{money(v.median as number)}</span>
                                  <span className="text-muted-foreground">
                                    {" "}· {v.count.toLocaleString("en-CA")} homes{within ? " · within budget" : ""}
                                  </span>
                                </>
                              ) : (
                                <span className="text-muted-foreground">Not enough homes</span>
                              )}
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                    <p className="text-xs text-muted-foreground">The City&apos;s assessed value is a tax valuation, not a sale price.</p>
                  </div>
                )}
                <div className="rounded-lg border border-dashed p-3 text-sm">
                  <p className="font-medium">Trade-off</p>
                  <p className="mt-1 text-muted-foreground">{r.tradeoff}</p>
                </div>
                <ListingsPanel community={r.community} ceiling={ceiling} homeType={budget?.home_type ?? "any"} />
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>

      {response.follow_ups && response.follow_ups.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>We noticed a few things</CardTitle>
            <CardDescription>Say yes and we will run your match again with that added.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {response.follow_ups.map((f) => (
              <div key={f.key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3 text-sm">
                <span>{f.question}</span>
                <Button size="sm" disabled={rerunning !== null} onClick={() => rerun(f)}>
                  {rerunning === f.key ? "Running…" : `Yes, add ${f.label}`}
                </Button>
              </div>
            ))}
            {rerunError && <p className="text-sm text-destructive">{rerunError}</p>}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Check a specific address</CardTitle>
          <CardDescription>Already looking at a home? See its City assessed value and how its community fits what you told us.</CardDescription>
        </CardHeader>
        <CardContent>
          <AddressCheck weights={response.weights} ceiling={ceiling} homeType={budget?.home_type ?? "any"} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How we scored these</CardTitle>
          <CardDescription>The scoring is plain code. The agents read your profile and explain the result.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 text-sm">
          {response.branches?.length > 0 && (
            <ul className="flex flex-col gap-1">
              {response.branches.map((b) => (
                <li key={b} className="flex items-start gap-2">
                  <BadgeCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                  {b}
                </li>
              ))}
            </ul>
          )}
          {response.trace?.length > 0 && (
            <details className="rounded-lg border p-3">
              <summary className="cursor-pointer font-medium">Agent trace</summary>
              <ul className="mt-3 flex flex-col gap-1 text-muted-foreground">
                {response.trace.map((t, i) => (
                  <li key={i} className="flex justify-between gap-4">
                    <span>
                      <span className="font-medium text-foreground">{t.agent}</span>
                      {t.detail ? ` · ${t.detail}` : ""}
                    </span>
                    <span className="tabular-nums">{t.ms} ms</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="flex items-start gap-2 text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {response.data_limits} LRT distance is measured from the centre of each community, so it is approximate.
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Button render={<Link href="/app/new" />} nativeButton={false}>Start a new match</Button>
        <Button variant="outline" render={<Link href="/app/matches" />} nativeButton={false}>
          My matches
        </Button>
      </div>
    </div>
  )
}
