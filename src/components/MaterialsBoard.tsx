"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { RotateCcw, Search, TrendingDown, TrendingUp, X } from "lucide-react";

import { CoinValue } from "@/components/CoinValue";
import { qualityBorderClass, qualityColorClass } from "@/lib/format";
import type { MaterialMoverRow } from "@/lib/profit/engine";

export function MaterialsBoard({ materials }: { materials: MaterialMoverRow[] }) {
  const [search, setSearch] = useState("");
  const [subclass, setSubclass] = useState("all");

  const subclasses = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of materials) {
      const key = m.itemSubclass ?? "Other";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [materials]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials.filter((m) => {
      if (subclass !== "all" && (m.itemSubclass ?? "Other") !== subclass) return false;
      if (q && !m.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [materials, search, subclass]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-lg border border-line bg-raised p-4">
        <div
          className="flex flex-wrap items-center gap-1 border-b border-line pb-3"
          role="tablist"
          aria-label="Material categories"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subclass === "all"}
            onClick={() => setSubclass("all")}
            className={`ledger-interactive min-h-9 rounded border px-3 py-1 text-xs font-semibold ${
              subclass === "all"
                ? "border-gold bg-panel text-gold"
                : "border-transparent text-ink-dim hover:border-line hover:bg-inset hover:text-ink"
            }`}
          >
            All Reagents ({materials.length})
          </button>
          {subclasses.slice(0, 8).map(([name, count]) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={subclass === name}
              onClick={() => setSubclass(name)}
              className={`ledger-interactive min-h-9 rounded border px-3 py-1 text-xs font-semibold ${
                subclass === name
                  ? "border-gold bg-panel text-gold"
                  : "border-transparent text-ink-dim hover:border-line hover:bg-inset hover:text-ink"
              }`}
            >
              {name} ({count})
            </button>
          ))}
        </div>

        <div className="relative max-w-md">
          <Search
            size={14}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
            aria-hidden
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter herbs, ores, dust, leather…"
            aria-label="Filter materials"
            className="ledger-interactive h-10 w-full rounded border border-line bg-inset pl-9 pr-8 text-sm text-ink placeholder:text-ink-faint focus:border-gold focus:outline-none"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear filter"
              className="ledger-interactive absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-faint hover:text-ink"
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-raised">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <div className="heading-2">No materials match this filter</div>
            <p className="body-1">Clear the category or search term to inspect all indexed reagents.</p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSubclass("all");
              }}
              className="ledger-interactive mt-1 inline-flex h-10 items-center gap-2 rounded border border-gold/60 bg-panel px-4 text-xs font-semibold text-gold hover:border-gold"
            >
              <RotateCcw size={14} strokeWidth={1.75} aria-hidden />
              Reset filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-rail text-xs font-semibold tracking-wider text-ink-faint uppercase">
                  <th className="py-3 pl-4 pr-3">Material</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3 text-right">Min Buyout</th>
                  <th className="px-3 py-3 text-right">Market Value</th>
                  <th className="px-3 py-3 text-right">vs 7d Avg</th>
                  <th className="px-3 py-3 text-right">AH Supply</th>
                  <th className="py-3 pl-3 pr-4 text-right">Recipes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((m) => (
                  <tr key={m.itemId} className="ledger-interactive hover:bg-panel/60">
                    <td className="py-3 pl-4 pr-3">
                      <Link href={`/items/${m.itemId}`} className="group flex items-center gap-3">
                        {m.iconUrl ? (
                          <Image
                            src={m.iconUrl}
                            alt={m.name}
                            width={32}
                            height={32}
                            className={`wow-slot h-8 w-8 shrink-0 rounded border bg-inset ${qualityBorderClass(
                              m.quality,
                            )}`}
                          />
                        ) : (
                          <div className="h-8 w-8 shrink-0 rounded border border-line bg-inset" />
                        )}
                        <span className={`font-semibold group-hover:underline ${qualityColorClass(m.quality)}`}>
                          {m.name}
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-xs text-ink-faint">{m.itemSubclass ?? "Trade Goods"}</td>
                    <td className="px-3 py-3 text-right">
                      <CoinValue copper={m.minBuyout} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <CoinValue copper={m.marketValue} />
                    </td>
                    <td className="font-mono-num px-3 py-3 text-right text-xs font-semibold">
                      {m.pctVs7d !== null ? (
                        <span
                          className={`inline-flex items-center gap-1 ${
                            m.pctVs7d <= -8
                              ? "text-profit"
                              : m.pctVs7d >= 12
                                ? "text-loss"
                                : "text-ink-dim"
                          }`}
                        >
                          {m.pctVs7d < 0 ? (
                            <TrendingDown size={13} strokeWidth={1.75} aria-hidden />
                          ) : (
                            <TrendingUp size={13} strokeWidth={1.75} aria-hidden />
                          )}
                          {m.pctVs7d > 0 ? "+" : ""}
                          {m.pctVs7d.toFixed(1)}%
                        </span>
                      ) : (
                        <span className="text-ink-faint">Building 7d…</span>
                      )}
                    </td>
                    <td className="font-mono-num px-3 py-3 text-right text-xs text-ink-dim">
                      {m.totalQuantity.toLocaleString()}
                      <span className="ml-1 text-ink-faint">({m.numAuctions})</span>
                    </td>
                    <td className="font-mono-num py-3 pl-3 pr-4 text-right text-xs font-semibold text-gold">
                      {m.usedInRecipes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
