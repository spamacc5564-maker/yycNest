import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export const runtime = "nodejs"
export const maxDuration = 60

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

// Models are tried in this order. If GEMINI_MODEL is set in Vercel it goes first.
// gemini-3.8-flash has had capacity problems (timeouts and 503s), so it is the last resort.
// The Flash-Lite model is the fastest and is plenty for our short formatting and checking tasks.
const MODELS = Array.from(
  new Set(
    [
      process.env.GEMINI_MODEL,
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash",
      "gemini-3.6-flash",
      "gemini-3.8-flash",
    ].filter(Boolean) as string[],
  ),
)
// A model that just failed is skipped for two minutes, so one slow model cannot eat the whole time budget.
const cooldownUntil = new Map<string, number>()
const COOLDOWN_MS = 120000
const PER_CALL_MS = 12000 // one attempt on one model
const TOTAL_BUDGET_MS = 50000 // whole match, so we always answer before Vercel's 60 s limit

// ---------- Types ----------
// Distance-to-nearest-facility factors (from the City's Community Services dataset).
// Each needs two Supabase columns: km_to_nearest_<key> and nearest_<key>_name.
const FACILITIES = [
  { key: "attraction", one: "attraction", meaning: "being close to a City-listed attraction", words: /attraction|museum|zoo|sightsee|things to do|tourist|\barts?\b|theatre|theater/ },
  { key: "hospital", one: "public hospital", meaning: "being close to a public hospital", words: /hospital|health|medical|clinic|doctor|senior|elderly|newborn|pregnan/ },
  { key: "community_centre", one: "community centre", meaning: "being close to a community centre", words: /community (centre|center|hall)|meet neighbou?rs|neighbou?rhood events/ },
  { key: "library", one: "public library", meaning: "being close to a public library branch", words: /librar|\bbooks?\b|reading|study|students?/ },
] as const
type FacilityKey = (typeof FACILITIES)[number]["key"]
const WEIGHT_KEYS = ["parks", "rec", "offleash", "schools", "lrt", ...FACILITIES.map((f) => f.key)] as const
type Weights = Record<(typeof WEIGHT_KEYS)[number], number>
const kmOf = (r: Row, k: string): number | null => (r as any)["km_to_nearest_" + k] ?? null
const nameOf = (r: Row, k: string): string | null => (r as any)["nearest_" + k + "_name"] ?? null
const defaultWeights = (): Weights => Object.fromEntries(WEIGHT_KEYS.map((k) => [k, 5])) as Weights

// ---------- Budget and home values (plain code, never the AI) ----------
type HomeType = "any" | "detached" | "attached" | "condo"
const HOME_TYPES = [
  { key: "detached", label: "Detached" },
  { key: "attached", label: "Townhouse, duplex or fourplex" },
  { key: "condo", label: "Condo apartment" },
] as const
const MIN_HOMES_FOR_VALUE = 5 // fewer homes than this and the ingest stores no median
const valueOf = (r: Row, t: string): number | null => (r as any)["median_value_" + t] ?? null
const homesOf = (r: Row, t: string): number => Number((r as any)["count_" + t] ?? 0)

// Minimum down payment rule: 5% of the first $500,000, 10% of the part from $500,000 to $1.5M,
// and 20% of the whole price at $1.5M or more. This returns the highest price a down payment allows.
function ceilingFromDownPayment(d: number): number {
  if (d >= 300000) return Math.round(d / 0.2)
  if (d < 25000) return Math.round(d / 0.05)
  return Math.min(1499999, Math.round(500000 + (d - 25000) / 0.1))
}
// The same rule if closing costs (assumed 2% of the price) must also come out of the same savings.
function ceilingWithClosingCosts(s: number): number {
  if (s >= 330000) return Math.round(s / 0.22)
  if (s < 35000) return Math.round(s / 0.07)
  return Math.min(1499999, Math.round((s + 25000) / 0.12))
}
function moneyFromText(t: string): number | null {
  const m =
    t.match(/\$?\s?(\d[\d,]*(?:\.\d+)?)\s?(k|thousand)?\s*(?:as\s+(?:a\s+)?)?(?:down\s?payment|down)\b/i) ||
    t.match(/down\s?payment[^\d$]{0,25}\$?\s?(\d[\d,]*(?:\.\d+)?)\s?(k|thousand)?/i)
  if (!m) return null
  let n = Number(m[1].replace(/,/g, ""))
  if (m[2]) n *= 1000
  return Number.isFinite(n) && n >= 1000 && n <= 5000000 ? Math.round(n) : null
}
function homeTypeFromText(t: string): HomeType {
  if (/condo|apartment/.test(t)) return "condo"
  if (/townhouse|townhome|duplex|fourplex|row ?house/.test(t)) return "attached"
  if (/detached|single[- ]family|\bhouse\b/.test(t)) return "detached"
  return "any"
}
type Row = {
  community_name: string
  park_count: number
  rec_facility_count: number
  offleash_count: number
  school_count: number
  km_to_nearest_lrt: number | null
  [extra: string]: any // km_to_nearest_<facility> and nearest_<facility>_name columns
}
type Scored = Row & { score: number }
type MatchInput = {
  text: string
  hasDog?: boolean
  commute?: "drive" | "transit" | "both"
  priorities?: Partial<Weights>
  downPayment?: number
  homeType?: HomeType
}
type Profile = {
  has_dog: boolean
  commute_mode: "drive" | "transit" | "both"
  has_kids: boolean
  weights: Weights
  summary: string
  down_payment?: number | null
  home_type?: HomeType
}
type Narration = {
  communities: { community: string; headline: string; why: string; tradeoff: string }[]
}
type Verdict = { ok: boolean; issues: any[] }
type TraceStep = { agent: string; status: string; ms: number; detail?: string }
type Ctx = { deadline: number }

const DATA_LIMITS =
  "This tool uses City of Calgary open data on parks, recreation facilities, off-leash areas, schools, LRT access, distances to attractions, public hospitals, community centres and libraries, and typical City assessed home values (a tax valuation, not a sale price). It does not cover safety, commute time, restaurants, sale or listing prices, rents, clinics or family doctors."

// ---------- Helpers ----------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const clamp = (n: unknown, lo: number, hi: number, fallback: number) => {
  const v = Number(n)
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback
}
function parseJson<T>(text: string): T {
  const cleaned = text.replace(/```json|```/g, "").trim()
  const start = cleaned.indexOf("{")
  const end = cleaned.lastIndexOf("}")
  if (start === -1 || end === -1) throw new Error("Model did not return JSON")
  return JSON.parse(cleaned.slice(start, end + 1)) as T
}
function partsOf(data: any): any[] {
  const parts = data?.candidates?.[0]?.content?.parts
  if (!Array.isArray(parts)) {
    const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason || "no content"
    throw new Error("Gemini returned no content (" + reason + ")")
  }
  return parts
}
function textOf(data: any): string {
  return partsOf(data)
    .filter((p) => typeof p.text === "string" && !p.thought)
    .map((p) => p.text)
    .join("\n")
}
const issueText = (i: any): string =>
  typeof i === "string" ? i : [i?.community, i?.problem || i?.claim].filter(Boolean).join(": ") || "Unspecified issue"

// Our agents mostly reformat and check data, so keep the model's "thinking" low for speed.
// ("minimal" is not supported on Gemini 3.8 Flash, so we use "low".)
function thinkingFor(model: string): Record<string, unknown> | undefined {
  if (model.startsWith("gemini-3")) return { thinkingLevel: "low" }
  if (model.startsWith("gemini-2.5")) return { thinkingBudget: 0 }
  return undefined
}

type Attempt = { data?: any; status?: number; error?: string }

async function once(
  model: string,
  opts: { system: string; contents: any[]; tools?: any[]; json?: boolean; maxTokens?: number },
  thinking: Record<string, unknown> | undefined,
  timeoutMs: number,
): Promise<Attempt> {
  try {
    const res = await fetch(GEMINI_BASE + "/" + model + ":generateContent", {
      method: "POST",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY || "",
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: opts.contents,
        ...(opts.tools ? { tools: opts.tools } : {}),
        generationConfig: {
          maxOutputTokens: opts.maxTokens ?? 4096,
          ...(thinking ? { thinkingConfig: thinking } : {}),
          ...(opts.json && !opts.tools ? { responseMimeType: "application/json" } : {}),
        },
      }),
    })
    if (res.ok) return { data: await res.json() }
    const body = await res.text()
    return { status: res.status, error: "Gemini " + res.status + " (" + model + "): " + body.slice(0, 300) }
  } catch (e: any) {
    const timedOut = e?.name === "TimeoutError" || /timeout|abort/i.test(String(e?.message))
    return { status: 0, error: model + ": " + (timedOut ? "timed out" : String(e?.message || e)) }
  }
}

// Tries each model in turn. Timeouts, 404s and server errors move on to the next model.
async function callGemini(
  ctx: Ctx,
  opts: { system: string; contents: any[]; tools?: any[]; json?: boolean; maxTokens?: number },
) {
  const errors: string[] = []
  const now = Date.now()
  const ready = MODELS.filter((m) => (cooldownUntil.get(m) ?? 0) < now)
  const order = ready.length ? ready : MODELS
  for (const model of order) {
    let withThinking = true
    for (let attempt = 0; attempt < 2; attempt++) {
      const remaining = ctx.deadline - Date.now()
      if (remaining < 2500) throw new Error("Ran out of time. " + errors.join(" | "))
      const thinking = withThinking ? thinkingFor(model) : undefined
      const r = await once(model, opts, thinking, Math.min(PER_CALL_MS, remaining - 500))
      if (r.data) return { ...r.data, __model: model }
      const err = r.error || model + ": failed"
      errors.push(err)
      if (r.status === 400 && /api key/i.test(err)) throw new Error(err) // bad key: other models will fail too
      if (r.status === 400 && thinking && /thinking/i.test(err)) {
        withThinking = false // this model rejected the thinking setting, retry without it
        continue
      }
      if (r.status === 400) break // this model can't handle the request: try the next one
      cooldownUntil.set(model, Date.now() + COOLDOWN_MS)
      if (r.status === 404 || r.status === 0) break // model gone or too slow: next model
      if (r.status === 429 || (r.status ?? 0) >= 500) {
        await sleep(800)
        continue
      }
      throw new Error(err) // any other error: stop
    }
  }
  throw new Error(errors.join(" | ") || "Gemini call failed")
}

const userMsg = (text: string) => [{ role: "user", parts: [{ text }] }]

async function loadMetrics(): Promise<Row[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error("Supabase env vars are missing")
  const headers: Record<string, string> = { apikey: key }
  if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key
  const res = await fetch(url + "/rest/v1/community_metrics?select=*&limit=1000", { headers })
  if (!res.ok) throw new Error("Supabase " + res.status + ": " + (await res.text()).slice(0, 300))
  const rows = (await res.json()) as Row[]
  if (!rows.length) throw new Error("community_metrics is empty")
  return rows
}

// ---------- Ranking tool (deterministic scoring) ----------
function percentile(sorted: number[], v: number) {
  let below = 0
  let equal = 0
  for (const x of sorted) {
    if (x < v) below++
    else if (x === v) equal++
  }
  return (below + 0.5 * equal) / sorted.length
}

function scoreCommunities(rows: Row[], w: Weights): Scored[] {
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

function medians(rows: Row[]) {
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

// ---------- Fallbacks used when an AI agent is unavailable ----------
function keywordProfile(input: MatchInput): Profile {
  const t = input.text.toLowerCase()
  const weights = defaultWeights()
  for (const f of FACILITIES) if (f.words.test(t)) weights[f.key] = 8
  if (/\bparks?\b|green|trail|pathway|outdoor/.test(t)) weights.parks = 8
  if (/\brec\b|recreation|gym|pool|fitness|arena/.test(t)) weights.rec = 8
  if (/school|kids?|child|children|daycare/.test(t)) weights.schools = 8
  if (/dog|puppy|husky|\bpets?\b/.test(t)) weights.offleash = 8
  const transit = /transit|train|lrt|\bbus\b|no car/.test(t)
  if (transit) weights.lrt = 8
  return {
    has_dog: /dog|puppy|husky/.test(t),
    commute_mode: transit ? "transit" : /\bdrive|driving|\bcar\b/.test(t) ? "drive" : "both",
    has_kids: /kids?|child|children/.test(t),
    weights,
    down_payment: moneyFromText(t),
    home_type: homeTypeFromText(t),
    summary: "Based on the details you gave (the AI profile reader was unavailable, so keywords were used).",
  }
}

function plainNarration(top3: Scored[], med: ReturnType<typeof medians>): Narration {
  const n = (count: number, one: string, many: string) => count + " " + (count === 1 ? one : many)
  return {
    communities: top3.map((r) => {
      const farLrt = r.km_to_nearest_lrt !== null && r.km_to_nearest_lrt > med.km_to_nearest_lrt
      const nearest = FACILITIES.filter((f) => kmOf(r, f.key) != null)
        .map((f) => "the nearest " + f.one + " is " + kmOf(r, f.key) + " km away" + (nameOf(r, f.key) ? " (" + nameOf(r, f.key) + ")" : ""))
        .join("; ")
      const vals = HOME_TYPES.filter((h) => valueOf(r, h.key) != null && homesOf(r, h.key) >= MIN_HOMES_FOR_VALUE)
        .map((h) => h.label.toLowerCase() + " $" + Math.round(valueOf(r, h.key) as number).toLocaleString("en-CA"))
        .join(", ")
      const valuesText = vals ? " Typical assessed values: " + vals + " (assessed, not sale prices)." : ""
      return {
        community: r.community_name,
        headline: "Scores " + r.score + " out of 100 for your priorities",
        why:
          r.community_name +
          " scored " +
          r.score +
          ". It has " +
          n(r.park_count, "park", "parks") +
          ", " +
          n(r.rec_facility_count, "recreation facility", "recreation facilities") +
          ", " +
          n(r.offleash_count, "off-leash area", "off-leash areas") +
          " and " +
          n(r.school_count, "school", "schools") +
          ". City medians are " +
          med.park_count +
          " parks, " +
          med.rec_facility_count +
          " recreation facilities, " +
          med.offleash_count +
          " off-leash areas and " +
          med.school_count +
          " schools." +
          (nearest ? " Within the city, " + nearest + "." : "") +
          valuesText,
        tradeoff: farLrt
          ? "The nearest LRT station is " + r.km_to_nearest_lrt + " km away (city median " + med.km_to_nearest_lrt + " km)."
          : "No major trade-offs in this data.",
      }
    }),
  }
}

// ---------- Agent 1: Profile ----------
async function profileAgent(ctx: Ctx, input: MatchInput) {
  const data = await callGemini(ctx, {
    system:
      "You are the Profile agent for YYC Nest, a tool that matches relocating employees to Calgary communities. " +
      "Read the person's description and return ONLY a JSON object with this shape: " +
      '{"has_dog":boolean,"commute_mode":"drive"|"transit"|"both","has_kids":boolean,' +
      '"down_payment":number|null,"home_type":"any"|"detached"|"attached"|"condo",' +
      '"weights":{' + WEIGHT_KEYS.map((k) => '"' + k + '":0-10').join(",") + "}," +
      '"summary":"one plain sentence describing what this person wants"}. ' +
      "Weights express how much each measurable factor matters to them (parks, recreation facilities, off-leash dog areas, schools, LRT access, and these distance factors: " + FACILITIES.map((f) => f.key + " = " + f.meaning).join("; ") + "). If the person lists things that matter most, give those factors 8 or higher. " +
      "Use 5 for a factor they did not mention. Do not invent facts they did not state. " +
      "down_payment is the dollar amount they say they can put down (about 25k means 25000), or null if they did not say; never guess it. " +
      "home_type: detached = single detached house; attached = townhouse, duplex or fourplex; condo = apartment condo; any = not stated.",
    contents: userMsg(
      JSON.stringify({
        description: input.text,
        form: { hasDog: input.hasDog, commute: input.commute, priorities: input.priorities },
      }),
    ),
    json: true,
  })
  return parseJson<Profile>(textOf(data))
}

// ---------- Agent 2: Ranking (tool use) ----------
async function rankingAgent(ctx: Ctx, rows: Row[], profile: any, weights: Weights, eligible: (r: Row) => boolean) {
  const tools = [
    {
      functionDeclarations: [
        {
          name: "rank_communities",
          description:
            "Scores every Calgary community in the database using the given 0-10 weights and returns the top 10 with their real metrics.",
          parameters: {
            type: "OBJECT",
            properties: {
              weights: {
                type: "OBJECT",
                properties: Object.fromEntries(WEIGHT_KEYS.map((k) => [k, { type: "NUMBER" }])),
                required: [...WEIGHT_KEYS],
              },
            },
            required: ["weights"],
          },
        },
      ],
    },
  ]
  const contents: any[] = userMsg(
    "Profile: " +
      JSON.stringify(profile) +
      "\nFinal weights to use: " +
      JSON.stringify(weights) +
      '\nCall rank_communities once with exactly these weights. Then choose the best 3 communities from the returned top 10. Keep the score order unless the profile clearly justifies a different pick using the data. Reply ONLY with JSON: {"top3":["name","name","name"]}',
  )
  let top10: Scored[] = []
  let toolCalls = 0
  for (let i = 0; i < 3; i++) {
    const data = await callGemini(ctx, {
      system:
        "You are the Ranking agent for YYC Nest. You must use the rank_communities tool to see real data. Never invent community names.",
      contents,
      tools,
    })
    const parts = partsOf(data)
    const calls = parts.filter((p) => p.functionCall)
    if (calls.length) {
      contents.push({ role: "model", parts })
      const responses = calls.map((c) => {
        toolCalls++
        top10 = scoreCommunities(rows, weights).filter(eligible).slice(0, 10)
        return {
          functionResponse: {
            ...(c.functionCall.id ? { id: c.functionCall.id } : {}),
            name: c.functionCall.name,
            response: { top10 },
          },
        }
      })
      contents.push({ role: "user", parts: responses })
      continue
    }
    try {
      const picked = parseJson<{ top3: string[] }>(textOf(data)).top3
      const valid = picked.filter((n) => top10.some((r) => r.community_name === n))
      const unique = Array.from(new Set(valid))
      if (unique.length === 3) {
        return {
          top3: unique.map((n) => top10.find((r) => r.community_name === n)!),
          toolCalls,
          fallback: false,
        }
      }
    } catch {}
    break
  }
  // Branch: agent output was unusable, so fall back to pure score order.
  return { top3: scoreCommunities(rows, weights).filter(eligible).slice(0, 3), toolCalls, fallback: true }
}

// ---------- Agent 3: Narrator ----------
async function narratorAgent(ctx: Ctx, profile: any, top3: Scored[], med: any, issues?: any[]) {
  const data = await callGemini(ctx, {
    system:
      "You are the Narrator agent for YYC Nest. Voice: friendly, plain, evidence-first. " +
      "Explain why each community fits this person. Use ONLY numbers that appear in the data you are given " +
      "(the community's own metrics, its score, or the city median). Never mention safety, crime, commute times, restaurants, " +
      "sale prices, listings, or anything not in the data. Never say a community has a feature the data does not show. " +
      "Typical assessed values (median_value_detached, median_value_attached, median_value_condo, with count_* homes behind each) are the City's tax valuations, NOT sale prices or appraisals: always call them assessed values, only use a home type with at least 5 homes, and name the type (detached; townhouse, duplex or fourplex; condo). If profile.budget.applied is true you may say a type's typical assessed value is at or under profile.budget.ceiling, using the exact numbers. " +
      "The tradeoff must be a real weakness for THIS person, for example a factor they care about where the community is below the city median. " +
      "Being closer or better than the city median is NOT a tradeoff. If there is no real weakness, write exactly: No major trade-offs in this data. " +
      "When a city median is 0, do not write 'median of 0'. Say that at least half of Calgary communities have none. " +
      "Distance factors (attraction, hospital, community centre, library) are straight-line km from the community's centre to the nearest facility of that kind; its name is in the data. Hospitals are public hospitals only. Never claim anything about hours, services, wait times, quality or collections, and never mention clinics or family doctors. " +
      "Return ONLY JSON: " +
      '{"communities":[{"community":"exact name","headline":"max 12 words","why":"2-3 sentences with real numbers","tradeoff":"1 sentence"}]}',
    contents: userMsg(
      JSON.stringify({
        profile,
        top3,
        city_median: med,
        fix_these_problems_from_the_verifier: issues || [],
      }),
    ),
    json: true,
  })
  return parseJson<Narration>(textOf(data))
}

// ---------- Agent 4: Verifier ----------
async function verifierAgent(ctx: Ctx, narration: any, top3: Scored[], med: any, budget?: any) {
  const data = await callGemini(ctx, {
    system:
      "You are the Verifier agent for YYC Nest. Check every number and factual claim in the narration against the data rows and city medians. " +
      "A claim fails if a number does not match the data (rounding to the same value is fine), if it states a feature the data does not show, " +
      "or if it mentions safety, commute time, restaurants, sale prices or listings, or if it calls an assessed value a price or an appraisal (assessed values are fine when called assessed values). Budget claims must match budget.ceiling in the data. " +
      "If a city median is 0, the statement that at least half of Calgary communities have none is supported by the data. " +
      "Distance factors are to the nearest named facility only; flag any claim about hours, services, wait times, quality, collections, clinics or family doctors. " +
      "Return ONLY JSON: " +
      '{"ok":boolean,"issues":[{"community":"name","claim":"the claim","problem":"what is wrong","fix":"what the data actually says"}]}',
    contents: userMsg(JSON.stringify({ narration, rows: top3, city_median: med, budget })),
    json: true,
  })
  return parseJson<Verdict>(textOf(data))
}

// ---------- Orchestrator ----------
async function runMatch(input: MatchInput) {
  const ctx: Ctx = { deadline: Date.now() + TOTAL_BUDGET_MS }
  const trace: TraceStep[] = []
  const branches: string[] = []

  // Runs one step. A failure never stops the match: the caller picks a fallback.
  const step = async <T,>(
    agent: string,
    fn: () => Promise<T>,
    detail?: (r: T) => string,
  ): Promise<{ ok: true; value: T } | { ok: false; error: string }> => {
    const t = Date.now()
    try {
      const value = await fn()
      trace.push({ agent, status: "done", ms: Date.now() - t, detail: detail?.(value) })
      return { ok: true, value }
    } catch (e: any) {
      const error = String(e?.message || e).slice(0, 160)
      trace.push({ agent, status: "fallback", ms: Date.now() - t, detail: error })
      return { ok: false, error }
    }
  }

  const rows = await loadMetrics()
  trace.push({ agent: "Data", status: "done", ms: 0, detail: rows.length + " communities loaded" })

  const p = await step("Profile", () => profileAgent(ctx, input), (r) => r.summary)
  const profile: Profile = p.ok ? p.value : keywordProfile(input)
  if (!p.ok) branches.push("E: Profile agent unavailable, used your form answers and keywords instead")

  // Merge form inputs over the AI's reading of the text.
  const hasDog = input.hasDog ?? profile.has_dog
  const commute = input.commute ?? profile.commute_mode
  const w = defaultWeights()
  for (const k of Object.keys(w) as (keyof Weights)[]) {
    w[k] = clamp(input.priorities?.[k] ?? profile.weights?.[k], 0, 10, 5)
  }
  // Branch A: dog owners care a lot about off-leash areas.
  if (hasDog) {
    w.offleash = Math.min(10, Math.max(w.offleash + 3, 7))
    branches.push("A: dog owner, off-leash weight raised to " + w.offleash)
  }
  // Branch B: transit users depend on LRT; drivers barely do.
  if (commute === "transit") {
    w.lrt = Math.max(w.lrt, 9)
    branches.push("B: transit user, LRT weight raised to " + w.lrt)
  } else if (commute === "drive") {
    w.lrt = Math.min(w.lrt, 2)
    branches.push("B: drives, LRT weight lowered to " + w.lrt)
  }

  const med = medians(rows)

  // Branch H: budget. The AI only reads the number; the arithmetic below is plain code.
  const dpRaw = input.downPayment ?? profile.down_payment
  const downPayment =
    typeof dpRaw === "number" && Number.isFinite(dpRaw) && dpRaw >= 1000 && dpRaw <= 5000000 ? Math.round(dpRaw) : null
  const isType = (x: any) => ["detached", "attached", "condo"].includes(String(x))
  const wantedType: HomeType = isType(input.homeType) ? (input.homeType as HomeType) : isType(profile.home_type) ? (profile.home_type as HomeType) : "any"
  const ceiling = downPayment ? ceilingFromDownPayment(downPayment) : null
  const ceilingClosing = downPayment ? ceilingWithClosingCosts(downPayment) : null
  const typesToCheck: string[] = wantedType === "any" ? HOME_TYPES.map((h) => h.key) : [wantedType]
  const typeFilterOn = wantedType !== "any"
  // A community only counts for a chosen home type if it has enough homes of that type to report a value.
  const typeAvailable = (r: Row) => typesToCheck.some((t) => valueOf(r, t) != null && homesOf(r, t) >= MIN_HOMES_FOR_VALUE)
  const fits = (r: Row) =>
    ceiling != null &&
    typesToCheck.some((t) => valueOf(r, t) != null && homesOf(r, t) >= MIN_HOMES_FOR_VALUE && (valueOf(r, t) as number) <= ceiling)
  const passes = (r: Row) => (typeFilterOn ? typeAvailable(r) : true) && (ceiling != null ? fits(r) : true)
  const eligibleCount = rows.filter(passes).length
  const filterApplied = (typeFilterOn || ceiling != null) && eligibleCount > 0
  const budgetApplied = ceiling != null && filterApplied
  const eligible = (r: Row) => !filterApplied || passes(r)
  let budgetNote = ""
  if (ceiling != null && !filterApplied) {
    budgetNote = "No community has a typical assessed value under this budget for the home type you chose, so the budget was not used to narrow the list."
  } else if (budgetApplied && downPayment != null && ceiling != null) {
    branches.push(
      "H: budget, a $" + downPayment.toLocaleString("en-CA") + " down payment allows about $" + ceiling.toLocaleString("en-CA") +
        ", so only the " + eligibleCount + " communities with a typical assessed value at or under that were ranked",
    )
  }
  // Branch I: a chosen home type removes communities that have too few homes of that type.
  if (typeFilterOn && filterApplied) {
    const label = HOME_TYPES.find((h) => h.key === wantedType)?.label.toLowerCase()
    branches.push("I: home type, only the " + eligibleCount + " communities with at least " + MIN_HOMES_FOR_VALUE + " " + label + " homes were ranked")
  }
  const budget = {
    down_payment: downPayment,
    home_type: wantedType,
    ceiling,
    ceiling_with_closing: ceilingClosing,
    applied: budgetApplied,
    eligible_count: eligibleCount,
    note: budgetNote,
  }

  const profileForRanking = { ...profile, has_dog: hasDog, commute_mode: commute }
  const rk = await step(
    "Ranking",
    () => rankingAgent(ctx, rows, { ...profileForRanking, budget }, w, eligible),
    (r) => r.toolCalls + " tool call(s)" + (r.fallback ? ", used score-order fallback" : ""),
  )
  // Branch C: ranking agent failed or gave unusable output, so use pure score order.
  const ranked = rk.ok ? rk.value : { top3: scoreCommunities(rows, w).filter(eligible).slice(0, 3), toolCalls: 0, fallback: true }
  if (ranked.fallback) branches.push("C: ranking agent output unusable, fell back to score order")
  const top3 = ranked.top3

  const profileForNarration = { ...profile, has_dog: hasDog, commute_mode: commute, weights: w, budget }
  const nr = await step("Narrator", () => narratorAgent(ctx, profileForNarration, top3, med))
  let narration: Narration = nr.ok ? nr.value : plainNarration(top3, med)
  let verdict: Verdict
  let verifierRan = false

  if (!nr.ok) {
    // Branch F: no AI narration, so the explanations are written directly from the data.
    branches.push("F: Narrator agent unavailable, explanations written directly from the data")
    verdict = { ok: false, issues: ["The AI explanations were unavailable, so these were generated directly from City data."] }
  } else {
    const vr = await step("Verifier", () => verifierAgent(ctx, narration, top3, med, budget), (v) =>
      v.ok ? "all claims verified" : (v.issues?.length ?? 0) + " issue(s) found",
    )
    if (vr.ok) {
      verifierRan = true
      verdict = vr.value
    } else {
      // Branch G: verifier unavailable, so say plainly that the check did not run.
      branches.push("G: Verifier agent unavailable, numbers were not independently checked")
      verdict = { ok: false, issues: ["The Verifier agent was unavailable, so these numbers were not independently checked."] }
    }
  }

  // Branch D: verifier found problems, so the narrator rewrites once and it is re-checked.
  if (verifierRan && !verdict.ok) {
    branches.push("D: verifier flagged " + (verdict.issues?.length ?? 0) + " issue(s), narration rewritten")
    const rev = await step("Narrator (revision)", () => narratorAgent(ctx, profileForNarration, top3, med, verdict.issues))
    if (rev.ok) {
      narration = rev.value
      const re = await step("Verifier (recheck)", () => verifierAgent(ctx, narration, top3, med, budget), (v) =>
        v.ok ? "all claims verified" : (v.issues?.length ?? 0) + " issue(s) remain",
      )
      if (re.ok) verdict = re.value
    }
  }

  const list = Array.isArray(narration?.communities) ? narration.communities : []
  const results = top3.map((r, i) => {
    const n = list.find((c) => c.community === r.community_name) || list[i]
    const fb = plainNarration([r], med).communities[0]
    return {
      rank: i + 1,
      community: r.community_name,
      score: r.score,
      metrics: {
        parks: r.park_count,
        recreation_facilities: r.rec_facility_count,
        off_leash_areas: r.offleash_count,
        schools: r.school_count,
        km_to_nearest_lrt: r.km_to_nearest_lrt === null ? null : Math.round(r.km_to_nearest_lrt * 100) / 100,
        values: Object.fromEntries(HOME_TYPES.map((h) => [h.key, { median: valueOf(r, h.key), count: homesOf(r, h.key) }])),
        nearest: Object.fromEntries(
          FACILITIES.map((f) => [
            f.key,
            { km: kmOf(r, f.key) == null ? null : Math.round((kmOf(r, f.key) as number) * 100) / 100, name: nameOf(r, f.key) },
          ]),
        ),
      },
      headline: n?.headline || fb.headline,
      why: n?.why || fb.why,
      tradeoff: n?.tradeoff || fb.tradeoff,
    }
  })

  return {
    ok: true,
    profile: { ...profile, has_dog: hasDog, commute_mode: commute, down_payment: downPayment, home_type: wantedType },
    budget,
    weights: w,
    branches,
    city_median: med,
    results,
    verified: verdict.ok,
    verifier_issues: verdict.ok ? [] : (verdict.issues || []).map(issueText),
    data_limits: DATA_LIMITS,
    trace,
  }
}

// ---------- Routes ----------
function missingEnv() {
  return process.env.GEMINI_API_KEY ? null : "GEMINI_API_KEY is not set"
}

export async function POST(req: Request) {
  try {
    // Only signed-in users can spend AI quota.
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: "Please log in to run a match." }, { status: 401 })
    }
    const m = missingEnv()
    if (m) return NextResponse.json({ ok: false, error: m }, { status: 500 })
    const body = (await req.json().catch(() => null)) as MatchInput | null
    if (!body || !body.text || typeof body.text !== "string" || body.text.length > 2000) {
      return NextResponse.json({ ok: false, error: "text is required (max 2000 characters)" }, { status: 400 })
    }
    return NextResponse.json(await runMatch(body))
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: String(e?.message || e) }, { status: 500 })
  }
}

// Temporary browser-test route, protected by INGEST_SECRET. DELETE this whole function before submission.
// Speed test: /api/match?secret=...&ping=1
// Full run:   /api/match?secret=...&q=moving with a husky, I drive&dog=1&commute=drive
export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    if (!process.env.INGEST_SECRET || url.searchParams.get("secret") !== process.env.INGEST_SECRET) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
    }
    const m = missingEnv()
    if (m) return NextResponse.json({ ok: false, error: m }, { status: 500 })
    if (url.searchParams.get("ping") === "1") {
      const t = Date.now()
      const data = await callGemini(
        { deadline: Date.now() + 30000 },
        { system: "Reply with the single word ok.", contents: userMsg("ping"), maxTokens: 512 },
      )
      return NextResponse.json({ ok: true, ms: Date.now() - t, model: data.__model, reply: textOf(data) })
    }
    const commute = url.searchParams.get("commute") as MatchInput["commute"] | null
    const dog = url.searchParams.get("dog")
    return NextResponse.json(
      await runMatch({
        text: url.searchParams.get("q") || "I want parks and a rec centre",
        hasDog: dog === null ? undefined : dog === "1",
        commute: commute || undefined,
      }),
    )
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: String(e?.message || e) }, { status: 500 })
  }
}
