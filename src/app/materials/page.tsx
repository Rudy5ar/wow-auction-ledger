import { MaterialsBoard } from "@/components/MaterialsBoard";
import { DEFAULT_AH_ID } from "@/lib/blizzard/client";
import { formatRelativeTime } from "@/lib/format";
import { getCraftingDashboard } from "@/lib/profit/engine";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Material Trends",
};

export default async function MaterialsPage() {
  const data = await getCraftingDashboard(DEFAULT_AH_ID);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Material Trends &amp; Buy Signals
          </h1>
          <p className="mt-1 text-sm text-ink-dim">
            Crafting reagents on {data.market.rulesetName} · Alliance, ranked by discount vs 7-day average. Click any
            material to inspect its hourly price &amp; supply graph.
          </p>
        </div>
        <div className="rounded-lg border border-line bg-raised px-3 py-2 text-xs text-ink-faint">
          Updated <span className="font-mono-num font-semibold text-ink">{formatRelativeTime(data.market.lastIngestedAt)}</span>
        </div>
      </div>

      <MaterialsBoard materials={data.materialDeals} />
    </div>
  );
}
