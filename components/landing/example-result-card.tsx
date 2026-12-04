import { BadgeCheck, Dog, Dumbbell, GraduationCap, TrainFront, Trees } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

// Real numbers from a test run of YYC Nest, not invented figures.
const FACTS = [
  { icon: Trees, label: "55 parks", median: "City median 11" },
  { icon: Dumbbell, label: "3 rec facilities", median: "City median 0" },
  { icon: Dog, label: "4 off-leash areas", median: "City median 0" },
  { icon: GraduationCap, label: "6 schools", median: "City median 2" },
  { icon: TrainFront, label: "1.3 km to LRT", median: "City median 2.44 km" },
]

export function ExampleResultCard() {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="absolute -top-4 -left-4 hidden max-w-[16rem] rounded-2xl border bg-background px-4 py-3 text-sm shadow-sm sm:block">
        <p className="text-muted-foreground">You said</p>
        <p className="font-medium">{'"Moving with a husky, I drive, I want parks and a rec centre."'}</p>
      </div>
      <Card className="shadow-lg sm:mt-16">
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Badge className="w-fit bg-highlight text-highlight-foreground">#1 match</Badge>
              <CardTitle className="mt-2 text-xl">Lake Bonavista</CardTitle>
              <CardDescription>Exceptional parks and off-leash areas for active dog owners</CardDescription>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-3xl font-semibold text-primary">96</span>
              <span className="text-xs text-muted-foreground">match score</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2" aria-label="Real numbers">
            {FACTS.map((fact) => (
              <li key={fact.label} className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  <fact.icon className="size-4 text-success" aria-hidden="true" />
                  {fact.label}
                </span>
                <span className="text-xs text-muted-foreground">{fact.median}</span>
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <BadgeCheck className="size-4 text-success" aria-hidden="true" />
            Example from a real test run. A Verifier agent checks every number against City data.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
