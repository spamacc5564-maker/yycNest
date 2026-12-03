import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export const runtime = "nodejs"
export const maxDuration = 30

// Current MLS® listings for one community, from Mohammad Emon's free REST API (KO Realty).
// Terms we follow: show the attribution text it returns, link back to each listing's url,
// and keep requests low (120 per minute per IP) by only calling on a button click and caching.
const API = "https://mohammademon.ca/api/agent/search-listings"
const TTL_MS = 15 * 60 * 1000
const FALLBACK_ATTRIBUTION =
  "Listing data © 2026 The Canadian Real Estate Association. REALTOR®, MLS® and the associated logos are trademarks owned by CREA. Data via CREA DDF®, deemed reliable but not guaranteed. Presented by Mohammad Emon, REALTOR® — KO Realty, Calgary AB."

type Kind = "detached" | "attached" | "condo" | "other"

// ---- helpers (pure) ----
const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")

// Reads the listing's structure and ownership text. If the API words these differently than expected, the
// listing falls into "other", and "other" is still shown when the person chose "any".
function kindOf(l: any): Kind {
  const structure = String(l?.structureType ?? "")
  const ownership = String(l?.ownership ?? "")
  const condoOwned = /condo|strata/i.test(ownership)
  if (/apartment|condo/i.test(structure) || (condoOwned && !/row|town|duplex|house|semi/i.test(structure))) return "condo"
  if (/row|town|duplex|triplex|fourplex|semi|half/i.test(structure)) return "attached"
  if (/house/i.test(structure)) return "detached"
  return "other"
}

function shape(l: any) {
  return {
    mlsNumber: String(l.mlsNumber ?? ""),
    address: String(l.address ?? ""),
    community: String(l.community ?? ""),
    price: Number(l.price ?? 0),
    priceFormatted: String(l.priceFormatted ?? ""),
    bedrooms: l.bedrooms ?? null,
    bathrooms: l.bathrooms ?? null,
    livingAreaSqFt: l.livingAreaSqFt ?? null,
    kind: kindOf(l),
    structureType: String(l.structureType ?? ""),
    daysOnMarket: l.daysOnMarket ?? null,
    url: String(l.url ?? ""),
    photo: l.photo ? String(l.photo) : null,
  }
}

function pick(raw: any, community: string, homeType: string) {
  const all = (Array.isArray(raw?.results) ? raw.results : [])
    .filter((l: any) => norm(l.community) === norm(community))
    .map(shape)
    .filter((l: any) => l.price > 0 && l.url)
  return all
    .filter((l: any) => homeType === "any" || l.kind === homeType)
    .sort((a: any, b: any) => a.price - b.price)
}

// ---- tiny in-memory cache (per server instance, best effort) ----
const cache = new Map<string, { at: number; data: any }>()
async function fetchRaw(community: string, maxPrice?: number) {
  const key = norm(community) + "|" + (maxPrice ?? "")
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data
  const url = `${API}?city=Calgary&community=${encodeURIComponent(community)}&limit=50` + (maxPrice ? `&maxPrice=${maxPrice}` : "")
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "YYC-Nest-student-project" },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  })
  if (!res.ok) throw new Error("Listings service returned " + res.status)
  const data = await res.json()
  if (cache.size > 200) cache.clear()
  cache.set(key, { at: Date.now(), data })
  return data
}

export async function GET(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ ok: false, error: "Please log in." }, { status: 401 })

    const p = new URL(req.url).searchParams
    const community = (p.get("community") ?? "").trim()
    if (community.length < 2 || community.length > 80 || !/^[A-Za-z0-9 .'&/()-]+$/.test(community)) {
      return NextResponse.json({ ok: false, error: "Invalid community." }, { status: 400 })
    }
    const mp = Number(p.get("maxPrice"))
    const maxPrice = Number.isFinite(mp) && mp >= 50000 && mp <= 5000000 ? Math.round(mp) : undefined
    const ht = p.get("homeType") ?? "any"
    const homeType = ["detached", "attached", "condo"].includes(ht) ? ht : "any"

    const raw = await fetchRaw(community, maxPrice)
    const listings = pick(raw, community, homeType).filter((l: any) => maxPrice == null || l.price <= maxPrice)

    // Nothing under budget: show the cheapest current listings just above it, clearly labelled.
    let closest: any[] = []
    if (listings.length === 0 && maxPrice != null) {
      const rawAll = await fetchRaw(community)
      closest = pick(rawAll, community, homeType).filter((l: any) => l.price > maxPrice).slice(0, 2)
    }

    return NextResponse.json({
      ok: true,
      community,
      maxPrice: maxPrice ?? null,
      homeType,
      matched: listings.length,
      listings: listings.slice(0, 3),
      closest,
      attribution: String(raw?.attribution ?? FALLBACK_ATTRIBUTION),
      dataAsOf: raw?.dataAsOf ?? null,
      searchUrl: raw?.searchUrl ?? "https://mohammademon.ca/listings.html",
    })
  } catch (e: any) {
    const msg = e?.name === "TimeoutError" ? "The listings service took too long." : "The listings service is unavailable right now."
    return NextResponse.json({ ok: false, error: msg }, { status: 502 })
  }
}
