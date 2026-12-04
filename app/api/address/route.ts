import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import {
  FACILITIES,
  HOME_TYPES,
  MIN_HOMES_FOR_VALUE,
  WEIGHT_KEYS,
  defaultWeights,
  homesOf,
  kmOf,
  medians,
  nameOf,
  scoreCommunities,
  valueOf,
  type Row,
  type Weights,
} from "@/lib/scoring"

export const runtime = "nodejs"
export const maxDuration = 30

// Address check: finds one home in the City's public property assessment data, then compares its
// community with the priorities from the person's match. Nothing about the address is stored.

const BASE = "https://data.calgary.ca/resource/4bsw-nn7w.json"
const QUADS = ["NW", "NE", "SW", "SE"]
const KIND_BY_USE: Record<string, "detached" | "attached" | "condo"> = {
  R110: "detached", R111: "detached",
  R120: "attached", R401: "attached", R402: "attached", R410: "attached", R420: "attached",
  R201: "condo", R301: "condo",
}
const KIND_LABEL: Record<string, string> = {
  detached: "Detached",
  attached: "Townhouse, duplex or fourplex",
  condo: "Condo apartment",
  other: "Other residential",
}

// ---------- address reading (pure) ----------
function ordinalFix(t: string) {
  return /^\d+(ST|ND|RD|TH)$/.test(t) ? t.replace(/(ST|ND|RD|TH)$/, "") : t
}

function parseAddress(input: string) {
  let s = input.toUpperCase().replace(/[#,.]/g, " ")
  s = s.replace(/\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b/g, " ").replace(/\b(CALGARY|ALBERTA|AB)\b.*$/, " ")
  const tokens = s.split(/\s+/).filter(Boolean).map(ordinalFix)
  if (tokens.length < 2 || !/^\d+[A-Z]?$/.test(tokens[0])) return null
  const num = tokens[0]
  let rest = tokens.slice(1)
  let quad: string | null = null
  if (QUADS.includes(rest[rest.length - 1])) quad = rest.pop() as string
  if (rest.length === 0 || !rest.every((t) => /^[A-Z0-9'-]+$/.test(t))) return null
  return { num, street: rest, quad }
}

// "PL" fits "PLACE", "RD" fits "ROAD", "AV" fits "AVENUE": same first letter and the letters appear in order.
function abbrevOf(short: string, long: string) {
  if (short === long) return true
  if (!short || short[0] !== long[0] || short.length > long.length) return false
  let i = 0
  for (const ch of long) if (ch === short[i]) i++
  return i === short.length
}

// Compares what the person typed with an address as the City writes it, e.g. "15 DEERMEADE PL SE".
function matches(parsed: { num: string; street: string[]; quad: string | null }, cityAddress: string) {
  const parts = cityAddress.toUpperCase().split(/\s+/).filter(Boolean).map(ordinalFix)
  if (parts[0] !== parsed.num) return false
  let c = parts.slice(1)
  let cq: string | null = null
  if (QUADS.includes(c[c.length - 1])) cq = c.pop() as string
  if (parsed.quad && cq && parsed.quad !== cq) return false
  const t = parsed.street
  if (t.length === c.length) {
    for (let i = 0; i < c.length - 1; i++) if (t[i] !== c[i]) return false
    return abbrevOf(c[c.length - 1], t[t.length - 1]) || abbrevOf(t[t.length - 1], c[c.length - 1])
  }
  if (t.length === c.length - 1) return t.every((x, i) => x === c[i]) // street type left out
  return false
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "")
const money = (n: number) => "$" + Math.round(n).toLocaleString("en-CA")

async function loadRows(): Promise<Row[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error("Supabase env vars are missing")
  const headers: Record<string, string> = { apikey: key }
  if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key
  const res = await fetch(url + "/rest/v1/community_metrics?select=*&limit=1000", { headers })
  if (!res.ok) throw new Error("Supabase " + res.status)
  return (await res.json()) as Row[]
}

function medianOf(values: number[]) {
  const a = [...values].sort((x, y) => x - y)
  return a.length ? a[Math.floor(a.length / 2)] : null
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ ok: false, error: "Please log in." }, { status: 401 })

    const body = await req.json().catch(() => null)
    const input = String(body?.address ?? "").slice(0, 120)
    const parsed = parseAddress(input)
    if (!parsed) {
      return NextResponse.json({
        ok: true,
        status: "notfound",
        message: "Enter a street number and street name, for example 15 Deermeade Place SE. Leave out unit numbers.",
      })
    }

    // 1. Ask the City dataset for homes on that street number (letters and digits only, so the query is safe).
    const first = parsed.street[0].replace(/[^A-Z0-9]/g, "")
    const where = `upper(address) like '${parsed.num} ${first}%' AND assessment_class='RE'`
    const cols = "address,comm_code,comm_name,assessed_value,sub_property_use,year_of_construction,roll_year"
    const token = process.env.SOCRATA_APP_TOKEN
    const res = await fetch(
      `${BASE}?$select=${encodeURIComponent(cols)}&$where=${encodeURIComponent(where)}&$limit=60`,
      { headers: token ? { "X-App-Token": token } : {}, signal: AbortSignal.timeout(10000), cache: "no-store" },
    )
    if (!res.ok) throw new Error("City data service returned " + res.status)
    const found = ((await res.json()) as any[]).filter((r) => matches(parsed, String(r.address ?? "")))
    if (found.length === 0) {
      return NextResponse.json({
        ok: true,
        status: "notfound",
        message: "We couldn't find that address in the City's residential assessments. Check the street number and name, and leave out unit numbers.",
      })
    }
    const addresses = Array.from(new Set(found.map((r) => String(r.address))))
    if (addresses.length > 1) {
      return NextResponse.json({ ok: true, status: "choose", addresses: addresses.slice(0, 6) })
    }

    // 2. Summarise the property (a condo address can have several units).
    const values = found.map((r) => Number(r.assessed_value)).filter((v) => Number.isFinite(v) && v > 0)
    if (values.length === 0) return NextResponse.json({ ok: true, status: "notfound", message: "No assessed value is published for that address." })
    const uses: string[] = found.map((r) => KIND_BY_USE[String(r.sub_property_use)] ?? "other")
    const kind: string = uses.sort((a, b) => uses.filter((x) => x === b).length - uses.filter((x) => x === a).length)[0]
    const communityName = titleCase(String(found[0].comm_name ?? ""))
    const yearBuilt = Number(found[0].year_of_construction)

    // 3. Compare the community with this person's priorities (same scoring as the match).
    const w = defaultWeights()
    for (const k of WEIGHT_KEYS) {
      const v = Number(body?.weights?.[k])
      w[k] = Number.isFinite(v) ? Math.min(10, Math.max(0, v)) : 5
    }
    const mc = Number(body?.ceiling)
    const ceiling = Number.isFinite(mc) && mc > 0 ? mc : null
    const ht = String(body?.homeType ?? "any")
    const homeType = ["detached", "attached", "condo"].includes(ht) ? ht : "any"

    const rows = await loadRows()
    const row = rows.find((r) => norm(String(r.community_name)) === norm(communityName))
    const base = {
      ok: true,
      status: "found",
      address: addresses[0],
      community: communityName,
      kind,
      kindLabel: KIND_LABEL[kind],
      yearBuilt: Number.isFinite(yearBuilt) && yearBuilt > 1800 ? yearBuilt : null,
      rollYear: Number(found[0].roll_year) || null,
      units: found.length,
      value: { min: Math.min(...values), max: Math.max(...values), median: medianOf(values) as number },
    }
    if (!row) {
      return NextResponse.json({ ...base, fit: null, reasons: [{ tone: "info", text: `We don't have lifestyle data for ${communityName}, so only the assessed value is shown.` }] })
    }

    const scored = scoreCommunities(rows, w)
    const rankAll = scored.findIndex((r) => r.community_name === row.community_name) + 1
    const score = scored[rankAll - 1]?.score ?? 0
    const types: string[] = homeType === "any" ? HOME_TYPES.map((h) => h.key) : [homeType]
    const typeAvailable = (r: Row) => types.some((t) => valueOf(r, t) != null && homesOf(r, t) >= MIN_HOMES_FOR_VALUE)
    const fits = (r: Row) =>
      ceiling != null && types.some((t) => valueOf(r, t) != null && homesOf(r, t) >= MIN_HOMES_FOR_VALUE && (valueOf(r, t) as number) <= ceiling)
    const passes = (r: Row) => (homeType !== "any" ? typeAvailable(r) : true) && (ceiling != null ? fits(r) : true)
    const eligible = scored.filter(passes)
    const filtering = (ceiling != null || homeType !== "any") && eligible.length > 0
    const rankEligible = filtering ? eligible.findIndex((r) => r.community_name === row.community_name) + 1 : 0

    const quartile = Math.ceil(scored.length / 4)
    const half = Math.ceil(scored.length / 2)
    const lifestyle = rankAll <= quartile ? "Strong fit" : rankAll <= half ? "Reasonable fit" : "Weaker fit"

    // 4. Plain reasons, written in code from real numbers.
    const med = medians(rows)
    const reasons: { tone: "good" | "warn" | "info"; text: string }[] = []
    const typical = kind !== "other" ? valueOf(row, kind) : null
    const typicalN = kind !== "other" ? homesOf(row, kind) : 0
    if (ceiling != null) {
      const v = base.value.median
      reasons.push(
        v <= ceiling
          ? { tone: "good", text: `Assessed at ${money(v)}, within your estimated ceiling of ${money(ceiling)}.` }
          : { tone: "warn", text: `Assessed at ${money(v)}, about ${money(v - ceiling)} above your estimated ceiling of ${money(ceiling)}. Asking prices can differ from assessed values.` },
      )
    }
    if (typical != null && typicalN >= MIN_HOMES_FOR_VALUE) {
      const ratio = base.value.median / typical
      reasons.push({
        tone: "info",
        text: `Its assessed value is ${ratio > 1.1 ? "above" : ratio < 0.9 ? "below" : "in line with"} the typical ${KIND_LABEL[kind].toLowerCase()} in ${communityName} (${money(typical)}).`,
      })
    }
    const counts: [string, string, string, string][] = [
      ["parks", "park_count", "parks", "Parks"],
      ["rec", "rec_facility_count", "recreation facilities", "Recreation"],
      ["offleash", "offleash_count", "off-leash areas", "Off-leash areas"],
      ["schools", "school_count", "schools", "Schools"],
    ]
    for (const [wk, col, unit] of counts) {
      if (w[wk as keyof Weights] < 7) continue
      const n = Number((row as any)[col] ?? 0)
      const m = Number((med as any)[col] ?? 0)
      reasons.push({
        tone: n > m ? "good" : n < m ? "warn" : "info",
        text: `${n} ${unit} in ${communityName} (city median ${m}).`,
      })
    }
    if (w.lrt >= 7 && row.km_to_nearest_lrt != null) {
      const km = Number(row.km_to_nearest_lrt)
      reasons.push({ tone: km < med.km_to_nearest_lrt ? "good" : km > med.km_to_nearest_lrt ? "warn" : "info", text: `${km} km to the nearest LRT station (city median ${med.km_to_nearest_lrt} km).` })
    }
    for (const f of FACILITIES) {
      if (w[f.key] < 7) continue
      const km = kmOf(row, f.key)
      if (km == null) continue
      const m = Number((med as any)["km_to_nearest_" + f.key] ?? 0)
      const nm = nameOf(row, f.key)
      reasons.push({ tone: km < m ? "good" : km > m ? "warn" : "info", text: `Nearest ${f.one}: ${km} km${nm ? ` (${nm})` : ""}, city median ${m} km.` })
    }

    return NextResponse.json({
      ...base,
      fit: {
        lifestyle,
        score,
        rankAll,
        ofAll: scored.length,
        rankEligible: filtering ? rankEligible : null,
        ofEligible: filtering ? eligible.length : null,
        ceiling,
        withinBudget: ceiling != null ? base.value.median <= ceiling : null,
      },
      reasons,
    })
  } catch (e: any) {
    const msg = e?.name === "TimeoutError" ? "The City data service took too long. Please try again." : "We couldn't check that address right now."
    return NextResponse.json({ ok: false, error: msg }, { status: 502 })
  }
}
