"use client"

import { useState } from "react"
import { ExternalLink, House } from "lucide-react"
import { Button } from "@/components/ui/button"

type Listing = {
  mlsNumber: string
  address: string
  price: number
  priceFormatted: string
  bedrooms: number | null
  bathrooms: number | null
  livingAreaSqFt: number | null
  structureType: string
  daysOnMarket: number | null
  url: string
  photo: string | null
}
type Result = {
  matched: number
  listings: Listing[]
  closest: Listing[]
  attribution: string
  dataAsOf: string | null
}

const money = (n: number) => "$" + Math.round(n).toLocaleString("en-CA")

function Row({ l }: { l: Listing }) {
  const facts = [
    l.bedrooms != null ? `${l.bedrooms} bd` : null,
    l.bathrooms != null ? `${l.bathrooms} ba` : null,
    l.livingAreaSqFt ? `${l.livingAreaSqFt.toLocaleString("en-CA")} sq ft` : null,
    l.daysOnMarket != null ? `${l.daysOnMarket} days listed` : null,
  ].filter(Boolean)
  return (
    <li className="flex gap-3 rounded-lg bg-muted p-3 text-sm">
      {l.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={l.photo}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-16 w-24 shrink-0 rounded-md object-cover"
          onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")}
        />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold text-foreground">{l.priceFormatted || money(l.price)}</span>
        <span className="truncate">{l.address}</span>
        <span className="text-xs text-muted-foreground">{[l.structureType, ...facts].filter(Boolean).join(" · ")}</span>
        <a
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex w-fit items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          View listing <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </div>
    </li>
  )
}

export function ListingsPanel({ community, ceiling, homeType }: { community: string; ceiling: number | null; homeType: string }) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle")
  const [data, setData] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setState("loading")
    setError(null)
    try {
      const qs = new URLSearchParams({ community, homeType })
      if (ceiling) qs.set("maxPrice", String(ceiling))
      const res = await fetch(`/api/listings?${qs.toString()}`)
      const json = await res.json().catch(() => null)
      if (!json || !res.ok || !json.ok) throw new Error(json?.error || "Listings are unavailable right now.")
      setData(json as Result)
      setState("done")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Listings are unavailable right now.")
      setState("error")
    }
  }

  if (state === "idle" || state === "error") {
    return (
      <div className="flex flex-col gap-2">
        <Button type="button" variant="outline" size="sm" onClick={load} className="w-full">
          <House /> See current listings{ceiling ? ` up to ${money(ceiling)}` : ""}
        </Button>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    )
  }
  if (state === "loading") return <p className="text-sm text-muted-foreground">Checking current listings…</p>

  const r = data as Result
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">Current listings{ceiling ? ` up to ${money(ceiling)}` : ""}</p>
      {r.listings.length > 0 ? (
        <>
          <ul className="flex flex-col gap-2">{r.listings.map((l) => <Row key={l.mlsNumber} l={l} />)}</ul>
          {r.matched > r.listings.length && (
            <p className="text-xs text-muted-foreground">Showing the {r.listings.length} lowest-priced of {r.matched}.</p>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            No active listings{ceiling ? ` at or under ${money(ceiling)}` : ""} in {community} right now.
          </p>
          {r.closest.length > 0 && (
            <>
              <p className="text-xs font-medium">Closest above your budget</p>
              <ul className="flex flex-col gap-2">{r.closest.map((l) => <Row key={l.mlsNumber} l={l} />)}</ul>
            </>
          )}
        </>
      )}
      <p className="text-xs text-muted-foreground">Asking prices from active MLS® listings, not the City&apos;s assessed values.{r.dataAsOf ? ` As of ${new Date(r.dataAsOf).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}.` : ""}</p>
      <p className="text-[11px] leading-snug text-muted-foreground">{r.attribution}</p>
    </div>
  )
}
