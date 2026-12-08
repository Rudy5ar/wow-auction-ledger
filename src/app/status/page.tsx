import { DEFAULT_AH_ID } from "@/lib/blizzard/client";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import { getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sync Status",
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
      <section className="flex flex-col justify-between gap-4 border-b border-line pb-6 lg:flex-row lg:items-end">
        <div className="max-w-xl">
          <h1 className="heading-1">Sync Status</h1>
          <p className="body-1 mt-2">
            Hourly Blizzard Battle.net Auction House snapshots for WoW: Forever EU Normal (PvE) ·
            Alliance (Ruleset 2, AH #111).
          </p>
        </div>

        {/* Unified Health Strip */}
        <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-raised sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-3">
            <div className="label-1">Last Snapshot</div>
            <div className="font-mono-num mt-1 text-base font-semibold text-profit">
              {formatRelativeTime(marketRes.data?.last_ingested_at)}
            </div>
            <div className="caption-1 mt-1">{formatDateTime(marketRes.data?.last_ingested_at)}</div>
          </div>
          <div className="px-4 py-3">
            <div className="label-1">Recipes</div>
            <div className="font-mono-num mt-1 text-base font-semibold text-ink">
              {(recipeRes.data?.length ?? 0).toLocaleString()}
            </div>
            <div className="caption-1 mt-1">{profEntries.length} groups</div>
          </div>
          <div className="px-4 py-3">
            <div className="label-1">Items</div>
            <div className="font-mono-num mt-1 text-base font-semibold text-ink">
              {(itemRes.count ?? 0).toLocaleString()}
            </div>
            <div className="caption-1 mt-1">Icons &amp; vendor flags</div>
          </div>
          <div className="px-4 py-3">
            <div className="label-1">History</div>
            <div className="font-mono-num mt-1 text-base font-semibold text-gold">
              {(histRes.count ?? 0).toLocaleString()}
            </div>
            <div className="caption-1 mt-1">35-day retention</div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <section className="rounded-lg border border-line bg-raised p-6">
          <h2 className="heading-2">Indexed Professions</h2>
          <ul className="mt-4 divide-y divide-line text-sm">
            {profEntries.map(([name, count]) => (
              <li key={name} className="flex items-center justify-between py-2">
                <span className="text-ink">{name}</span>
                <span className="font-mono-num text-xs font-semibold text-gold">
                  {count.toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="overflow-hidden rounded-lg border border-line bg-raised">
          <div className="border-b border-line px-6 py-4">
            <h2 className="heading-2">Recent Ingestion Runs</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-rail text-xs font-semibold tracking-wider text-ink-faint uppercase">
                  <th className="py-3 pl-6 pr-3">Time</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Auctions</th>
                  <th className="px-3 py-3 text-right">Items Priced</th>
                  <th className="px-3 py-3 text-right">Duration</th>
                  <th className="py-3 pl-3 pr-6">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(runsRes.data ?? []).map((run) => (
                  <tr key={run.id} className="ledger-interactive hover:bg-panel/50">
                    <td className="font-mono-num py-3 pl-6 pr-3 text-ink-dim">
                      {formatDateTime(run.created_at)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold uppercase ${
                          run.status === "ok"
                            ? "border-profit/40 bg-profit/12 text-profit"
                            : "border-amber/40 bg-amber/12 text-amber"
                        }`}
                      >
                        {run.status}
                      </span>
                    </td>
                    <td className="font-mono-num px-3 py-3 text-right text-ink">
                      {Number(run.auctions_count).toLocaleString()}
                    </td>
                    <td className="font-mono-num px-3 py-3 text-right text-ink">
                      {Number(run.items_count).toLocaleString()}
                    </td>
                    <td className="font-mono-num px-3 py-3 text-right text-ink-faint">
                      {(run.duration_ms / 1000).toFixed(1)}s
                    </td>
                    <td className="font-mono-num py-3 pl-3 pr-6 text-ink-faint">
                      {run.message ?? "—"}
                    </td>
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
