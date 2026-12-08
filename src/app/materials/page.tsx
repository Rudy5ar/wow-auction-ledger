import { MaterialsBoard } from "@/components/MaterialsBoard";
import { DEFAULT_AH_ID } from "@/lib/blizzard/client";
import { formatRelativeTime } from "@/lib/format";
import { getCraftingDashboard } from "@/lib/profit/engine";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Materials",
};

export default async function MaterialsPage() {
  const data = await getCraftingDashboard(DEFAULT_AH_ID);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div className="max-w-xl">
          <h1 className="heading-1">Material Trends</h1>
          <p className="body-1 mt-2">
            Crafting reagents on {data.market.rulesetName} · Alliance, ranked by discount vs 7-day
            average. Select any material to inspect hourly price and supply history.
          </p>
        </div>
        <div className="rounded border border-line bg-raised px-4 py-2 text-xs text-ink-faint">
          Snapshot{" "}
          <span className="font-mono-num ml-1 font-semibold text-ink">
            {formatRelativeTime(data.market.lastIngestedAt)}
          </span>
        </div>
      </section>

      <MaterialsBoard materials={data.materialDeals} />
    </div>
  );
}
