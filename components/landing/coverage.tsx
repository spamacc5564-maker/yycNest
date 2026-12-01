import { HeartPulse, Info, Landmark, Library, Users, type LucideIcon } from "lucide-react"
import { METRIC_ICONS } from "@/components/shared/metric-icons"

const ITEMS: { key: string; title: string; body: string; icon: LucideIcon }[] = [
  { key: "parks", title: "Parks", body: "Park count and hectares of green space", icon: METRIC_ICONS.parks },
  { key: "recreation", title: "Recreation", body: "City rec centres, pools and arenas", icon: METRIC_ICONS.recreation },
  { key: "offLeash", title: "Off-leash dog areas", body: "Designated off-leash parks and trails", icon: METRIC_ICONS.offLeash },
  { key: "schools", title: "Schools", body: "Public and Catholic school locations", icon: METRIC_ICONS.schools },
  { key: "lrt", title: "LRT access", body: "Distance to the nearest CTrain station", icon: METRIC_ICONS.lrt },
  { key: "attraction", title: "Attractions", body: "Distance to the nearest City-listed attraction", icon: Landmark },
  { key: "hospital", title: "Hospitals", body: "Distance to the nearest public hospital", icon: HeartPulse },
  { key: "community_centre", title: "Community centres", body: "Distance to the nearest community centre", icon: Users },
  { key: "library", title: "Libraries", body: "Distance to the nearest public library branch", icon: Library },
]

export function Coverage() {
  return (
    <section aria-labelledby="coverage-title" className="bg-sky py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-success">What we cover</p>
          <h2 id="coverage-title" className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Nine factors, all from City of Calgary open data
          </h2>
        </div>
        <ul className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <li key={item.key} className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
                <span className="flex size-10 items-center justify-center rounded-xl bg-success/10 text-success">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.body}</p>
              </li>
            )
          })}
        </ul>
        <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Info className="size-4 shrink-0" aria-hidden="true" />
          Safety, commute-time and clinic data are not included yet.
        </p>
      </div>
    </section>
  )
}
