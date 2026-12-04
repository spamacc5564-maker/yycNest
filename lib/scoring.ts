// Shared scoring code for the address check (a copy of what app/api/match/route.ts uses).
// TODO at revamp time: make app/api/match/route.ts import this file too, so there is one copy.
export type Row = {
  community_name: string
  park_count: number
  rec_facility_count: number
  offleash_count: number
  school_count: number
  km_to_nearest_lrt: number | null
  [extra: string]: any // km_to_nearest_<facility> and nearest_<facility>_name columns
}

// Distance-to-nearest-facility factors (from the City's Community Services dataset).
// Each needs two Supabase columns: km_to_nearest_<key> and nearest_<key>_name.
export const FACILITIES = [
  { key: "attraction", one: "attraction", meaning: "being close to a City-listed attraction", words: /attraction|museum|zoo|sightsee|things to do|tourist|\barts?\b|theatre|theater/ },
  { key: "hospital", one: "public hospital", meaning: "being close to a public hospital", words: /hospital|health|medical|clinic|doctor|senior|elderly|newborn|pregnan/ },
  { key: "community_centre", one: "community centre", meaning: "being close to a community centre", words: /community (centre|center|hall)|meet neighbou?rs|neighbou?rhood events/ },
  { key: "library", one: "public library", meaning: "being close to a public library branch", words: /librar|\bbooks?\b|reading|study|students?/ },
] as const
export type FacilityKey = (typeof FACILITIES)[number]["key"]
export const WEIGHT_KEYS = ["parks", "rec", "offleash", "schools", "lrt", ...FACILITIES.map((f) => f.key)] as const
export type Weights = Record<(typeof WEIGHT_KEYS)[number], number>
export const kmOf = (r: Row, k: string): number | null => (r as any)["km_to_nearest_" + k] ?? null
export const nameOf = (r: Row, k: string): string | null => (r as any)["nearest_" + k + "_name"] ?? null
export const defaultWeights = (): Weights => Object.fromEntries(WEIGHT_KEYS.map((k) => [k, 5])) as Weights


// ---------- Budget and home values (plain code, never the AI) ----------
export type HomeType = "any" | "detached" | "attached" | "condo"
export const HOME_TYPES = [
  { key: "detached", label: "Detached" },
  { key: "attached", label: "Townhouse, duplex or fourplex" },
  { key: "condo", label: "Condo apartment" },
] as const
export const MIN_HOMES_FOR_VALUE = 5 // fewer homes than this and the ingest stores no median
export const valueOf = (r: Row, t: string): number | null => (r as any)["median_value_" + t] ?? null
export const homesOf = (r: Row, t: string): number => Number((r as any)["count_" + t] ?? 0)

// Minimum down payment rule: 5% of the first $500,000, 10% of the part from $500,000 to $1.5M,
// and 20% of the whole price at $1.5M or more. This returns the highest price a down payment allows.

export function percentile(sorted: number[], v: number) {
  let below = 0
  let equal = 0
  for (const x of sorted) {
    if (x < v) below++
    else if (x === v) equal++
  }
  return (below + 0.5 * equal) / sorted.length
}

export function scoreCommunities(rows: Row[], w: Weights): Scored[] {
  const col = (f: (r: Row) => number) => rows.map(f).sort((a, b) => a - b)
  const parks = col((r) => r.park_count)
  const rec = col((r) => r.rec_facility_count)
  const off = col((r) => r.offleash_count)
  const sch = col((r) => r.school_count)
  const lrt = col((r) => r.km_to_nearest_lrt ?? 999)
  const fac = Object.fromEntries(FACILITIES.map((f) => [f.key, col((r) => kmOf(r, f.key) ?? 999)]))
  const total = WEIGHT_KEYS.reduce((sum, k) => sum + w[k], 0) || 1
  return rows
    .map((r) => {
      let s =
        w.parks * percentile(parks, r.park_count) +
        w.rec * percentile(rec, r.rec_facility_count) +
        w.offleash * percentile(off, r.offleash_count) +
        w.schools * percentile(sch, r.school_count) +
        w.lrt * (1 - percentile(lrt, r.km_to_nearest_lrt ?? 999))
      for (const f of FACILITIES) s += w[f.key] * (1 - percentile(fac[f.key], kmOf(r, f.key) ?? 999))
      return { ...r, score: Math.round((s / total) * 1000) / 10 }
    })
    .sort((a, b) => b.score - a.score)
}

export function medians(rows: Row[]) {
  const med = (f: (r: Row) => number) => {
    const a = rows.map(f).sort((x, y) => x - y)
    return a[Math.floor(a.length / 2)]
  }
  const out: Record<string, number> = {
    park_count: med((r) => r.park_count),
    rec_facility_count: med((r) => r.rec_facility_count),
    offleash_count: med((r) => r.offleash_count),
    school_count: med((r) => r.school_count),
    km_to_nearest_lrt: Math.round(med((r) => r.km_to_nearest_lrt ?? 0) * 100) / 100,
  }
  for (const f of FACILITIES) out["km_to_nearest_" + f.key] = Math.round(med((r) => kmOf(r, f.key) ?? 0) * 100) / 100
  for (const h of HOME_TYPES) {
    const vals = rows
      .filter((r) => valueOf(r, h.key) != null && homesOf(r, h.key) >= MIN_HOMES_FOR_VALUE)
      .map((r) => valueOf(r, h.key) as number)
      .sort((a, b) => a - b)
    if (vals.length) out["median_value_" + h.key] = vals[Math.floor(vals.length / 2)]
  }
  return out as Record<string, number> & { park_count: number; rec_facility_count: number; offleash_count: number; school_count: number; km_to_nearest_lrt: number }
}


export type Scored = Row & { score: number }
