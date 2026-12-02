/**
 * YYC Nest: property assessment ingestion (run about once a year, when the City publishes new assessments).
 * Path in repo: app/api/admin/ingest-assessments/route.ts
 *
 * Visit  https://YOUR-SITE.vercel.app/api/admin/ingest-assessments?secret=YOUR_INGEST_SECRET
 *
 * What it does:
 *  1. Asks the City's "Current Year Property Assessments (Parcel)" dataset to GROUP residential homes by
 *     community, property use and assessed value, and to count how many properties share each value.
 *     (Values are rounded, so this is far smaller than downloading 580,000 parcels.)
 *  2. Works out an exact median assessed value per community for three home types.
 *  3. Saves ONLY those per-community summaries into Supabase `community_metrics`.
 *     No addresses, roll numbers or owner details are ever downloaded or stored.
 *
 * An assessed value is the City's tax valuation, NOT a sale price or an appraisal.
 *
 * Env vars: same as the main ingest (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, INGEST_SECRET),
 * plus the optional SOCRATA_APP_TOKEN.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BASE = "https://data.calgary.ca/resource";
const PAGE = 50000; // the portal's maximum rows per request
const MIN_COUNT = 5; // fewer properties than this: we do not report a median

// City subproperty use codes (from the "Assessment Subproperty Use Codes" list).
// Left out on purpose: parking units (A004), storage units (A005), vacant land (A006), raw land (A000),
// duplex buildings (R121) and rental condo buildings (R202, R302).
const GROUPS = {
  detached: ["R110", "R111"], // Detached, Detached with Backyard Suite
  attached: ["R120", "R401", "R402", "R410", "R420"], // Duplex, Townhouse, Townhouse Complex, Fourplexes
  condo: ["R201", "R301"], // Low Rise and High Rise Apartment Condo
} as const;
type GroupKey = keyof typeof GROUPS;
const GROUP_KEYS = Object.keys(GROUPS) as GroupKey[];
const USE_TO_GROUP = new Map<string, GroupKey>();
for (const g of GROUP_KEYS) for (const u of GROUPS[g]) USE_TO_GROUP.set(u, g);

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

async function getJson(url: string) {
  const token = process.env.SOCRATA_APP_TOKEN;
  const res = await fetch(url, { cache: "no-store", headers: token ? { "X-App-Token": token } : {} });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url.slice(0, 160)}`);
  return res.json();
}

/** Median of values given as [value, howManyPropertiesHaveIt] pairs. */
function weightedMedian(pairs: [number, number][]): number | null {
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
  const total = sorted.reduce((s, p) => s + p[1], 0);
  if (!total) return null;
  const half = total / 2;
  let cum = 0;
  for (const [value, n] of sorted) {
    cum += n;
    if (cum >= half) return value;
  }
  return null;
}

const enc = encodeURIComponent;

function pageUrl(offset: number) {
  const uses = [...USE_TO_GROUP.keys()].map((u) => `'${u}'`).join(",");
  const where = `assessment_class='RE' AND property_type='LI' AND sub_property_use in(${uses})`;
  const cols = "comm_code,sub_property_use,assessed_value";
  return (
    `${BASE}/4bsw-nn7w.json?$select=${enc(cols + ",count(*) as n")}` +
    `&$where=${enc(where)}&$group=${enc(cols)}&$order=${enc(cols)}&$limit=${PAGE}&$offset=${offset}`
  );
}

export async function GET(req: Request) {
  try {
    const secret = new URL(req.url).searchParams.get("secret");
    if (!process.env.INGEST_SECRET || secret !== process.env.INGEST_SECRET) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supaUrl || !serviceKey) {
      return Response.json({ error: "Missing Supabase URL or SUPABASE_SECRET_KEY" }, { status: 500 });
    }
    const authHeaders: Record<string, string> = { apikey: serviceKey };
    if (serviceKey.startsWith("eyJ")) authHeaders.Authorization = `Bearer ${serviceKey}`;

    // 1. Community code -> community name (same names the main ingest uses)
    const comm = await getJson(`${BASE}/surr-xmvs.json?$select=${enc("comm_code,name,class")}&$limit=5000`);
    const codeToName = new Map<string, string>();
    for (const c of comm) {
      if (c.class === "Residential" && c.comm_code && c.name) codeToName.set(c.comm_code, titleCase(c.name));
    }
    if (codeToName.size === 0) throw new Error("Could not read community codes from the boundaries dataset");

    // 2. Grouped assessment rows, a few pages at a time
    const rows: any[] = [];
    let pages = 0;
    for (let start = 0; start < 20 * PAGE; start += 3 * PAGE) {
      const batch = await Promise.all([0, 1, 2].map((i) => getJson(pageUrl(start + i * PAGE))));
      let done = false;
      for (const p of batch) {
        pages++;
        rows.push(...p);
        if (p.length < PAGE) done = true;
      }
      if (done) break;
    }
    if (rows.length === 0) throw new Error("The assessment query returned no rows");

    const yearRows = await getJson(`${BASE}/4bsw-nn7w.json?$select=roll_year&$group=roll_year`);
    const rollYear = Math.max(...yearRows.map((r: any) => Number(r.roll_year)).filter(Number.isFinite));

    // 3. Collect value -> count per community and home type
    type Acc = Record<GroupKey, Map<number, number>>;
    const byName = new Map<string, Acc>();
    const cityAcc: Acc = { detached: new Map(), attached: new Map(), condo: new Map() };
    let ignored = 0;
    for (const r of rows) {
      const name = codeToName.get(r.comm_code);
      const g = USE_TO_GROUP.get(r.sub_property_use);
      const value = Number(r.assessed_value);
      const n = Number(r.n);
      if (!name || !g) {
        ignored += Number.isFinite(n) ? n : 0;
        continue;
      }
      if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(n)) continue;
      let acc = byName.get(name);
      if (!acc) {
        acc = { detached: new Map(), attached: new Map(), condo: new Map() };
        byName.set(name, acc);
      }
      acc[g].set(value, (acc[g].get(value) ?? 0) + n);
      cityAcc[g].set(value, (cityAcc[g].get(value) ?? 0) + n);
    }

    // 4. One update per community (every residential community is updated so old values never linger)
    const updates: { name: string; body: Record<string, number | null> }[] = [];
    for (const name of new Set(codeToName.values())) {
      const acc = byName.get(name);
      const body: Record<string, number | null> = { assessment_roll_year: rollYear };
      for (const g of GROUP_KEYS) {
        const pairs = acc ? [...acc[g].entries()] : [];
        const count = pairs.reduce((s, p) => s + p[1], 0);
        body[`count_${g}`] = count;
        body[`median_value_${g}`] = count >= MIN_COUNT ? weightedMedian(pairs) : null;
      }
      updates.push({ name, body });
    }

    let updated = 0;
    for (let i = 0; i < updates.length; i += 25) {
      const results = await Promise.all(
        updates.slice(i, i + 25).map(async (u) => {
          const res = await fetch(
            `${supaUrl}/rest/v1/community_metrics?community_name=eq.${enc(u.name)}&select=community_name`,
            {
              method: "PATCH",
              headers: { ...authHeaders, "Content-Type": "application/json", Prefer: "return=representation" },
              body: JSON.stringify(u.body),
            }
          );
          if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`);
          return ((await res.json()) as any[]).length;
        })
      );
      updated += results.reduce((s, n) => s + n, 0);
    }

    const withValues = Object.fromEntries(
      GROUP_KEYS.map((g) => [g, updates.filter((u) => u.body[`median_value_${g}`] != null).length])
    );
    const cityMedian = Object.fromEntries(GROUP_KEYS.map((g) => [g, weightedMedian([...cityAcc[g].entries()])]));

    return Response.json({
      ok: true,
      roll_year: rollYear,
      grouped_rows_read: rows.length,
      pages_fetched: pages,
      properties_ignored: ignored,
      communities_updated: updated,
      communities_with_median: withValues,
      city_median_assessed_value: cityMedian,
      sample: updates.slice(0, 3),
    });
  } catch (e: any) {
    return Response.json({ ok: false, error: String(e?.message ?? e) }, { status: 500 });
  }
}
