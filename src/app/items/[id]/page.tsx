import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

import { CoinValue } from "@/components/CoinValue";
import { PriceTrendChart } from "@/components/PriceTrendChart";
import { formatDateTime, formatRelativeTime, qualityColorClass, wowheadClassicUrl } from "@/lib/format";
import { getItemDetailWithHistory } from "@/lib/profit/itemHistory";

export const dynamic = "force-dynamic";

export default async function ItemDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const itemId = Number.parseInt(id, 10);
  if (!Number.isFinite(itemId) || itemId <= 0) notFound();

  const detail = await getItemDetailWithHistory(itemId, 30);
  if (!detail) notFound();

  const { item, latest, history, craftedBy, usedIn } = detail;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/"
        className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-ink-dim hover:text-gold"
      >
        <ArrowLeft size={14} />
        Back to Craft Profit
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div className="flex items-center gap-4">
          {item.iconUrl ? (
            <Image
              src={item.iconUrl}
              alt={item.name}
              width={56}
              height={56}
              className="h-14 w-14 rounded-xl border border-line-strong"
            />
          ) : (
            <div className="h-14 w-14 rounded-xl border border-line bg-raised" />
          )}
          <div>
            <h1 className={`font-display text-2xl font-bold tracking-tight ${qualityColorClass(item.quality)}`}>
              {item.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-faint">
              <span>
                {item.itemClass ?? "Item"}
                {item.itemSubclass ? ` · ${item.itemSubclass}` : ""}
              </span>
              {item.isVendorItem && item.purchasePrice > 0 ? (
                <span className="rounded bg-panel px-2 py-0.5 text-ink-dim">
                  Vendor: <CoinValue copper={item.purchasePrice} />
                </span>
              ) : null}
              <a
                href={wowheadClassicUrl(item.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-gold hover:underline"
              >
                Wowhead Classic
                <ArrowUpRight size={12} />
              </a>
            </div>
            {item.description ? (
              <p className="mt-2 max-w-2xl text-xs text-profit/90">{item.description}</p>
            ) : null}
          </div>
        </div>
        {latest ? (
          <div className="rounded-lg border border-line bg-raised px-3 py-2 text-xs text-ink-faint">
            Snapshot{" "}
            <span className="font-mono-num font-semibold text-ink" title={formatDateTime(latest.snapshotAt)}>
              {formatRelativeTime(latest.snapshotAt)}
            </span>
          </div>
        ) : null}
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">Min Buyout</div>
          <div className="mt-1.5 text-lg font-bold">
            <CoinValue copper={latest?.minBuyout} />
          </div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">Market Value</div>
          <div className="mt-1.5 text-lg font-bold">
            <CoinValue copper={latest?.marketValue} />
          </div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">7d Average</div>
          <div className="mt-1.5 text-lg font-bold">
            <CoinValue copper={latest?.avg7d} />
          </div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">vs 7d Avg</div>
          <div className="font-mono-num mt-1.5 text-lg font-bold">
            {latest?.pctVs7d !== null && latest?.pctVs7d !== undefined ? (
              <span className={latest.pctVs7d < 0 ? "text-profit" : "text-gold"}>
                {latest.pctVs7d > 0 ? "+" : ""}
                {latest.pctVs7d.toFixed(1)}%
              </span>
            ) : (
              <span className="text-ink-faint">—</span>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">AH Supply</div>
          <div className="font-mono-num mt-1.5 text-lg font-bold text-ink">
            {latest ? latest.totalQuantity.toLocaleString() : "—"}
          </div>
          {latest ? (
            <div className="text-[11px] text-ink-faint">{latest.numAuctions} listings</div>
          ) : null}
        </div>
      </div>

      {/* Main Price & Supply Trend Chart */}
      <section className="rounded-xl border border-line bg-raised p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-ink">
            Hourly Price &amp; Supply Trend
          </h2>
          <span className="text-xs text-ink-faint">{history.length} snapshots recorded</span>
        </div>
        <PriceTrendChart history={history} />
      </section>

      {/* Crafted By / Used In */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-raised p-5">
          <h2 className="font-display text-sm font-semibold text-ink">
            Crafted By ({craftedBy.length})
          </h2>
          {craftedBy.length === 0 ? (
            <p className="mt-2 text-xs text-ink-faint">Raw / dropped / vendor item (not crafted).</p>
          ) : (
            <ul className="mt-3 divide-y divide-line/60 text-xs">
              {craftedBy.map((r) => (
                <li key={r.recipeId} className="flex items-center justify-between py-2">
                  <span className="font-medium text-ink">{r.recipeName}</span>
                  <span className="text-ink-faint">
                    {r.professionName} · yields ×{r.craftedQty}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-line bg-raised p-5">
          <h2 className="font-display text-sm font-semibold text-ink">
            Used As Reagent In ({usedIn.length})
          </h2>
          {usedIn.length === 0 ? (
            <p className="mt-2 text-xs text-ink-faint">Not used as a reagent in indexed crafting recipes.</p>
          ) : (
            <ul className="mt-3 max-h-64 divide-y divide-line/60 overflow-y-auto text-xs">
              {usedIn.map((u) => (
                <li key={u.recipeId} className="flex items-center justify-between py-2">
                  {u.craftedItemId ? (
                    <Link href={`/items/${u.craftedItemId}`} className="font-medium text-gold hover:underline">
                      {u.recipeName}
                    </Link>
                  ) : (
                    <span className="font-medium text-ink">{u.recipeName}</span>
                  )}
                  <span className="text-ink-faint">
                    {u.professionName} · needs {u.quantity}×
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
