import { DEFAULT_AH_ID } from "@/lib/blizzard/client";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import { getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "AH Sync Status",
};

export default async function StatusPage() {
  const supabase = getSupabaseClient();
  const [marketRes, runsRes, recipeRes, itemRes, histRes] = await Promise.all([
    supabase.from("markets").select("*").eq("ah_id", DEFAULT_AH_ID).single(),
    supabase
      .from("ingest_runs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("recipes").select("profession_name"),
    supabase.from("items").select("id", { count: "exact", head: true }),
    supabase.from("item_price_history").select("id", { count: "exact", head: true }),
  ]);

  const countsByProf = new Map<string, number>();
  for (const r of recipeRes.data ?? []) {
    countsByProf.set(r.profession_name, (countsByProf.get(r.profession_name) ?? 0) + 1);
  }
  const profEntries = [...countsByProf.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-line pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink">AH Sync Status</h1>
        <p className="mt-1 text-sm text-ink-dim">
          Automated Blizzard Battle.net Game Data ingestion for WoW: Forever EU Normal (PvE) · Alliance (Ruleset 2, AH #111).
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">Last Snapshot</div>
          <div className="font-mono-num mt-1.5 text-lg font-bold text-profit">
            {formatRelativeTime(marketRes.data?.last_ingested_at)}
          </div>
          <div className="mt-0.5 text-xs text-ink-faint">
            {formatDateTime(marketRes.data?.last_ingested_at)}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">Indexed Recipes</div>
          <div className="font-mono-num mt-1.5 text-lg font-bold text-ink">
            {(recipeRes.data?.length ?? 0).toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-ink-faint">{profEntries.length} professions</div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">Catalog Items</div>
          <div className="font-mono-num mt-1.5 text-lg font-bold text-ink">
            {(itemRes.count ?? 0).toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-ink-faint">With icons &amp; vendor flags</div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">History Points</div>
          <div className="font-mono-num mt-1.5 text-lg font-bold text-gold">
            {(histRes.count ?? 0).toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-ink-faint">35-day rolling retention</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <section className="rounded-xl border border-line bg-raised p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Professions Indexed</h2>
          <ul className="mt-3 divide-y divide-line/60 text-xs">
            {profEntries.map(([name, count]) => (
              <li key={name} className="flex items-center justify-between py-2">
                <span className="text-ink">{name}</span>
                <span className="font-mono-num font-semibold text-gold">{count} recipes</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="overflow-hidden rounded-xl border border-line bg-raised">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-ink">Recent Ingestion Runs</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-rail/60 text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
                  <th className="px-4 py-2.5">Time</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Auctions</th>
                  <th className="px-3 py-2.5">Items Priced</th>
                  <th className="px-3 py-2.5">Duration</th>
                  <th className="px-4 py-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {(runsRes.data ?? []).map((run) => (
                  <tr key={run.id}>
                    <td className="font-mono-num px-4 py-2.5 text-ink-dim">
                      {formatDateTime(run.created_at)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          run.status === "ok"
                            ? "bg-profit/15 text-profit"
                            : "bg-amber/15 text-amber"
                        }`}
                      >
                        {run.status}
                      </span>
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-ink">
                      {Number(run.auctions_count).toLocaleString()}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-ink">
                      {Number(run.items_count).toLocaleString()}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-ink-faint">
                      {(run.duration_ms / 1000).toFixed(1)}s
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-ink-faint">{run.message ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
