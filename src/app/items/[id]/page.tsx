import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

import { CoinValue } from "@/components/CoinValue";
import { PriceTrendChart } from "@/components/PriceTrendChart";
import {
  formatDateTime,
  formatRelativeTime,
  qualityBorderClass,
  qualityColorClass,
  wowheadClassicUrl,
} from "@/lib/format";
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
        className="ledger-interactive inline-flex w-fit items-center gap-2 text-xs font-medium text-ink-dim hover:text-gold"
      >
        <ArrowLeft size={14} strokeWidth={1.75} aria-hidden />
        Back to Craft Ledger
      </Link>

      {/* Item Masthead */}
      <section className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
        <div className="flex items-start gap-4">
          {item.iconUrl ? (
            <Image
              src={item.iconUrl}
              alt={item.name}
              width={56}
              height={56}
              className={`wow-slot h-14 w-14 shrink-0 rounded-md border bg-inset ${qualityBorderClass(
                item.quality,
              )}`}
            />
          ) : (
            <div className="h-14 w-14 shrink-0 rounded-md border border-line bg-inset" />
          )}
          <div>
            <h1 className={`heading-1 ${qualityColorClass(item.quality)}`}>{item.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-faint">
              <span>
                {item.itemClass ?? "Item"}
                {item.itemSubclass ? ` · ${item.itemSubclass}` : ""}
              </span>
              {item.isVendorItem && item.purchasePrice > 0 ? (
                <span className="rounded border border-line bg-raised px-2 py-0.5 text-ink-dim">
                  Vendor: <CoinValue copper={item.purchasePrice} />
                </span>
              ) : null}
              <a
                href={wowheadClassicUrl(item.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="ledger-interactive inline-flex items-center gap-1 font-medium text-gold hover:underline"
              >
                Wowhead Classic
                <ArrowUpRight size={13} strokeWidth={1.75} aria-hidden />
              </a>
            </div>
            {item.description ? (
              <p className="mt-2 max-w-2xl text-xs text-profit">{item.description}</p>
            ) : null}
          </div>
        </div>
        {latest ? (
          <div className="rounded border border-line bg-raised px-4 py-2 text-xs text-ink-faint">
            Snapshot{" "}
            <span
              className="font-mono-num ml-1 font-semibold text-ink"
              title={formatDateTime(latest.snapshotAt)}
            >
              {formatRelativeTime(latest.snapshotAt)}
            </span>
          </div>
        ) : null}
      </section>

      {/* Unified Price Strip */}
      <section className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-raised sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <div className="label-1">Min Buyout</div>
          <div className="mt-2 text-lg font-semibold">
            <CoinValue copper={latest?.minBuyout} />
          </div>
        </div>
        <div className="p-4">
          <div className="label-1">Market Value</div>
          <div className="mt-2 text-lg font-semibold">
            <CoinValue copper={latest?.marketValue} />
          </div>
        </div>
        <div className="p-4">
          <div className="label-1">7d Average</div>
          <div className="mt-2 text-lg font-semibold">
            <CoinValue copper={latest?.avg7d} />
          </div>
        </div>
        <div className="p-4">
          <div className="label-1">vs 7d Avg</div>
          <div className="font-mono-num mt-2 text-lg font-semibold">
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
        <div className="col-span-2 p-4 sm:col-span-1">
          <div className="label-1">AH Supply</div>
          <div className="font-mono-num mt-2 text-lg font-semibold text-ink">
            {latest ? latest.totalQuantity.toLocaleString() : "—"}
          </div>
          {latest ? <div className="caption-1 mt-1">{latest.numAuctions} listings</div> : null}
        </div>
      </section>

      {/* Main Price & Supply Trend Chart */}
      <section className="rounded-lg border border-line bg-raised p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="heading-2">Hourly Price &amp; Supply Trend</h2>
          <span className="font-mono-num caption-1">{history.length} snapshots</span>
        </div>
        <PriceTrendChart history={history} />
      </section>

      {/* Crafted By / Used In */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-line bg-raised p-6">
          <h2 className="heading-2">Crafted By ({craftedBy.length})</h2>
          {craftedBy.length === 0 ? (
            <p className="body-1 mt-2">Raw, dropped, or vendor item (not crafted).</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {craftedBy.map((r) => (
                <li key={r.recipeId} className="flex items-center justify-between py-2">
                  <span className="font-medium text-ink">{r.recipeName}</span>
                  <span className="caption-1">
                    {r.professionName} · yields ×{r.craftedQty}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-line bg-raised p-6">
          <h2 className="heading-2">Used As Reagent In ({usedIn.length})</h2>
          {usedIn.length === 0 ? (
            <p className="body-1 mt-2">Not used as a reagent in indexed recipes.</p>
          ) : (
            <ul className="mt-3 max-h-64 divide-y divide-line overflow-y-auto text-sm">
              {usedIn.map((u) => (
                <li key={u.recipeId} className="flex items-center justify-between py-2">
                  {u.craftedItemId ? (
                    <Link
                      href={`/items/${u.craftedItemId}`}
                      className="font-medium text-gold hover:underline"
                    >
                      {u.recipeName}
                    </Link>
                  ) : (
                    <span className="font-medium text-ink">{u.recipeName}</span>
                  )}
                  <span className="caption-1">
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
