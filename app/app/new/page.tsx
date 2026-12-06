"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Building, Building2, Car, Dog, Dumbbell, GraduationCap, HeartPulse, House, Landmark, Library, PiggyBank, TrainFront, Trees, TriangleAlert, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { ChoiceChip } from "@/components/app/new/choice-chip"
import { MATCH_STEPS, MatchProgress } from "@/components/app/new/match-progress"
import { NewMatchHero } from "@/components/app/new/new-match-hero"
import { saveReport, type Commute, type HomeType, type MatchResponse } from "@/lib/match-types"

const EXAMPLES = [
  "Moving from Toronto with a husky. I drive. I want parks and a rec centre.",
  "No car, I take the train downtown. Want a gym nearby.",
  "Two kids starting elementary school and a lab. Lots of parks, please.",
]

// The labels below are sent to the AI as part of the text, so keep the wording.
const PRIORITIES = [
  { key: "parks", label: "Parks and green space", icon: Trees },
  { key: "recreation", label: "Recreation facilities", icon: Dumbbell },
  { key: "schools", label: "Schools", icon: GraduationCap },
  { key: "attraction", label: "Attractions", icon: Landmark },
  { key: "hospital", label: "Hospitals", icon: HeartPulse },
  { key: "community_centre", label: "Community centres", icon: Users },
  { key: "library", label: "Libraries", icon: Library },
] as const

const HOME_OPTIONS: { value: HomeType; label: string; icon?: typeof House }[] = [
  { value: "any", label: "Any" },
  { value: "detached", label: "Detached", icon: House },
  { value: "attached", label: "Townhouse or duplex", icon: Building },
  { value: "condo", label: "Condo", icon: Building2 },
]

export default function NewMatchPage() {
  const router = useRouter()
  const [text, setText] = useState("")
  const [hasDog, setHasDog] = useState(false)
  const [commute, setCommute] = useState<Commute>("drive")
  const [priorities, setPriorities] = useState<string[]>([])
  const [downPayment, setDownPayment] = useState("")
  const [homeType, setHomeType] = useState<HomeType>("any")
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current) clearInterval(timer.current)
    }
  }, [])

  function togglePriority(key: string) {
    setPriorities((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (text.trim().length < 10) {
      setError("Tell us a little more about your life in Calgary (at least a sentence).")
      return
    }
    setError(null)
    setLoading(true)
    setStep(0)
    // The progress steps are an indicator. The real per-agent timings appear on the results page.
    timer.current = setInterval(() => setStep((s) => Math.min(s + 1, MATCH_STEPS.length - 1)), 1100)

    const dpDigits = Number(downPayment.replace(/[^\d.]/g, ""))
    const dpNumber = Number.isFinite(dpDigits) && dpDigits > 0 ? dpDigits : undefined
    const extra = priorities.length
      ? ` Things that matter most to me: ${PRIORITIES.filter((p) => priorities.includes(p.key))
          .map((p) => p.label.toLowerCase())
          .join(", ")}.`
      : ""

    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.trim() + extra, hasDog, commute, downPayment: dpNumber, homeType }),
      })
      const data = (await res.json().catch(() => null)) as MatchResponse | null
      if (!data) throw new Error("The service took too long to respond.")
      if (!res.ok || !data.ok) throw new Error(data.error || "Something went wrong.")
      const id = await saveReport({ inputText: text.trim(), hasDog, commute, response: data })
      router.push(`/app/match/${id}`)
    } catch (err) {
      if (timer.current) clearInterval(timer.current)
      setLoading(false)
      setError(
        err instanceof Error && err.message !== "Failed to fetch"
          ? `The matching service had a problem: ${err.message}. Please try again.`
          : "We couldn't reach the matching service. Check your connection and try again.",
      )
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-5">
        <MatchProgress activeIndex={step} title="Finding your communities" />
        <p className="text-center text-sm text-muted-foreground">
          Four agents are working through 223 Calgary communities. This takes a few seconds.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <NewMatchHero />

      <form onSubmit={handleSubmit} noValidate className="relative z-10 -mt-28 flex flex-col gap-6 px-2 sm:px-6">
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="font-display text-xl">Tell us about your life</CardTitle>
            <CardDescription>Pets, how you get around, what you do on weekends.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Moving with a husky, I drive, I want parks and a rec centre."
              rows={5}
              aria-label="Describe your life in Calgary"
              maxLength={800}
              className="text-base"
            />
            <div className="flex flex-wrap gap-2" aria-label="Example descriptions">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setText(ex)}
                  className="rounded-full border border-input bg-card px-3 py-1.5 text-left text-xs text-muted-foreground transition-all hover:-translate-y-0.5 hover:border-foreground/40 hover:bg-accent hover:text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {ex}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">A few quick details</CardTitle>
            <CardDescription>Everything here is optional except the dog and commute choices.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-7">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="dog" className="flex items-center gap-2 text-sm font-medium">
                <Dog className="size-4 text-primary" aria-hidden="true" />
                I have a dog
              </label>
              <Switch id="dog" checked={hasDog} onCheckedChange={setHasDog} />
            </div>

            <div className="flex flex-col gap-3">
              <p id="commute-label" className="text-sm font-medium">How do you get around?</p>
              <div role="radiogroup" aria-labelledby="commute-label" className="flex flex-wrap gap-2">
                <ChoiceChip role="radio" icon={Car} selected={commute === "drive"} onClick={() => setCommute("drive")}>
                  I drive
                </ChoiceChip>
                <ChoiceChip role="radio" icon={TrainFront} selected={commute === "transit"} onClick={() => setCommute("transit")}>
                  I take transit
                </ChoiceChip>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="dp" className="flex items-center gap-2 text-sm font-medium">
                <PiggyBank className="size-4 text-primary" aria-hidden="true" />
                Down payment <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                <Input id="dp" inputMode="numeric" placeholder="e.g. 25,000" value={downPayment} onChange={(e) => setDownPayment(e.target.value)} className="h-11 pl-7 text-base" />
              </div>
              <p className="text-xs text-muted-foreground">
                We use it to estimate the highest price you could buy and to narrow communities by typical assessed home values. It is an estimate, not mortgage approval.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <p id="home-label" className="text-sm font-medium">
                Home type <span className="font-normal text-muted-foreground">(optional)</span>
              </p>
              <div role="radiogroup" aria-labelledby="home-label" className="flex flex-wrap gap-2">
                {HOME_OPTIONS.map((o) => (
                  <ChoiceChip key={o.value} role="radio" icon={o.icon} selected={homeType === o.value} onClick={() => setHomeType(o.value)}>
                    {o.label}
                  </ChoiceChip>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <p id="matters-label" className="text-sm font-medium">
                What matters most? <span className="font-normal text-muted-foreground">(optional)</span>
              </p>
              <div role="group" aria-labelledby="matters-label" className="flex flex-wrap gap-2">
                {PRIORITIES.map((p) => (
                  <ChoiceChip key={p.key} icon={p.icon} selected={priorities.includes(p.key)} onClick={() => togglePriority(p.key)}>
                    {p.label}
                  </ChoiceChip>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive">
            <TriangleAlert />
            <AlertTitle>We couldn&apos;t run your match</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="sticky bottom-4 z-20 flex flex-col gap-3 sm:static">
          <Button type="submit" size="lg" className="h-12 text-base font-semibold shadow-lg sm:shadow-none">
            Find my communities
          </Button>
          <p className="text-xs text-muted-foreground">
            We use parks, recreation, off-leash areas, schools, LRT access, distances to attractions, hospitals, community centres and libraries, and typical City assessed home values. We do not cover safety, commute time, restaurants, clinics or sale prices.
          </p>
        </div>
      </form>
    </div>
  )
}
