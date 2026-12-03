import { createClient } from "@/lib/supabase/client"

// Types and helpers for real match results.
// Reports are saved to the Supabase `reports` table (private to each signed-in user).
// If a save fails, the report is kept in this browser so the user never loses a result.

export type Commute = "drive" | "transit"
export type HomeType = "any" | "detached" | "attached" | "condo"

export interface MatchMetrics {
  parks: number
  recreation_facilities: number
  off_leash_areas: number
  schools: number
  km_to_nearest_lrt: number
  // Nearest attraction, hospital, community centre and library. Older saved reports will not have this.
  nearest?: Record<string, { km: number | null; name: string | null }>
  // Typical (median) City assessed value per home type, with how many homes it is based on.
  values?: Record<string, { median: number | null; count: number }>
}

export interface MatchResult {
  rank: number
  community: string
  score: number
  metrics: MatchMetrics
  headline: string
  why: string
  tradeoff: string
}

export interface TraceStep {
  agent: string
  status: string
  ms: number
  detail?: string
}

export interface MatchResponse {
  ok: boolean
  error?: string
  profile: {
    has_dog: boolean
    commute_mode: string
    has_kids: boolean
    weights: Record<string, number>
    summary: string
    down_payment?: number | null
    home_type?: HomeType
    plans_kids?: boolean
    kids_in_years?: number | null
  }
  follow_ups?: { key: string; label: string; question: string }[]
  budget?: {
    down_payment: number | null
    home_type: HomeType
    ceiling: number | null
    ceiling_with_closing: number | null
    applied: boolean
    eligible_count: number
    note: string
  }
  weights: Record<string, number>
  branches: string[]
  city_median: {
    park_count: number
    rec_facility_count: number
    offleash_count: number
    school_count: number
    km_to_nearest_lrt: number
  } & { [key: string]: number | undefined }
  results: MatchResult[]
  verified: boolean
  verifier_issues: string[]
  data_limits: string
  trace: TraceStep[]
}

export interface SavedReport {
  id: string
  createdAt: string
  inputText: string
  hasDog: boolean
  commute: Commute
  response: MatchResponse
}

const LOCAL_KEY = "yycnest:reports"
const isUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

export type NewReport = Omit<SavedReport, "id" | "createdAt">

function readLocal(): SavedReport[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY)
    return raw ? (JSON.parse(raw) as SavedReport[]) : []
  } catch {
    return []
  }
}

function writeLocal(list: SavedReport[]) {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 30)))
  } catch {
    // storage blocked or full
  }
}

function rowToReport(row: any): SavedReport {
  return {
    id: row.id,
    createdAt: row.created_at,
    inputText: row.input_text,
    hasDog: Boolean(row.profile?.hasDog),
    commute: row.profile?.commute === "transit" ? "transit" : "drive",
    response: row.results as MatchResponse,
  }
}

// Saves to Supabase and returns the new report's id.
export async function saveReport(report: NewReport): Promise<string> {
  try {
    const supabase = createClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) throw new Error("not signed in")
    const { data, error } = await supabase
      .from("reports")
      .insert({
        user_id: auth.user.id,
        input_text: report.inputText,
        profile: { hasDog: report.hasDog, commute: report.commute, summary: report.response.profile?.summary ?? null },
        results: report.response,
        report_md: null,
      })
      .select("id")
      .single()
    if (error || !data) throw error ?? new Error("no row returned")
    return data.id as string
  } catch {
    // Keep the result in this browser instead of losing it.
    const id = "local-" + newReportId()
    writeLocal([{ id, createdAt: new Date().toISOString(), ...report }, ...readLocal()])
    return id
  }
}

export async function getReport(id: string): Promise<SavedReport | undefined> {
  if (!isUuid(id)) return readLocal().find((r) => r.id === id)
  const { data, error } = await createClient().from("reports").select("*").eq("id", id).maybeSingle()
  if (error || !data) return undefined
  return rowToReport(data)
}

export async function loadReports(): Promise<SavedReport[]> {
  const { data, error } = await createClient().from("reports").select("*").order("created_at", { ascending: false }).limit(50)
  const remote = error || !data ? [] : data.map(rowToReport)
  return [...remote, ...readLocal()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function deleteReport(id: string): Promise<void> {
  if (isUuid(id)) {
    await createClient().from("reports").delete().eq("id", id)
  } else {
    writeLocal(readLocal().filter((r) => r.id !== id))
  }
}

export function newReportId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10)
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" })
}
