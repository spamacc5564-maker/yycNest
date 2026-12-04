import { NextResponse } from "next/server"

export const runtime = "nodejs"

// Saves a realtor access request (just an email) into the Supabase `waitlist` table.
// Public on purpose, so it has a hidden-field trap and a small per-IP limit against spam.
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/
const hits = new Map<string, number[]>()
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5

function tooMany(ip: string) {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 500) hits.clear()
  return recent.length > MAX_PER_WINDOW
}

export async function POST(req: Request) {
  try {
    const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim()
    if (tooMany(ip)) return NextResponse.json({ ok: false, error: "Too many tries. Please wait a few minutes." }, { status: 429 })

    const body = await req.json().catch(() => null)
    if (body?.website) return NextResponse.json({ ok: true }) // a bot filled the hidden field: pretend success

    const email = String(body?.email ?? "").trim().toLowerCase()
    if (email.length > 254 || !EMAIL.test(email)) {
      return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 })
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) throw new Error("Supabase env vars are missing")
    const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json", Prefer: "return=minimal" }
    if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key

    const res = await fetch(`${url}/rest/v1/waitlist`, {
      method: "POST",
      headers,
      body: JSON.stringify({ email, audience: "realtor" }),
    })
    if (res.status === 409) return NextResponse.json({ ok: true }) // already on the list
    if (!res.ok) throw new Error("Supabase " + res.status)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: false, error: "Something went wrong. Please try again." }, { status: 500 })
  }
}
