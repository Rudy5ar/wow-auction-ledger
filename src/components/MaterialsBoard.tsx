"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Search, TrendingDown, TrendingUp } from "lucide-react";

import { CoinValue } from "@/components/CoinValue";
import { qualityColorClass } from "@/lib/format";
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-raised p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubclass("all")}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              subclass === "all"
                ? "border-gold/50 bg-gold/15 text-gold"
                : "border-line bg-ground/60 text-ink-dim hover:text-ink"
            }`}
          >
            All Reagents ({materials.length})
          </button>
          {subclasses.slice(0, 8).map(([name, count]) => (
            <button
              key={name}
              type="button"
              onClick={() => setSubclass(name)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                subclass === name
                  ? "border-gold/50 bg-gold/15 text-gold"
                  : "border-line bg-ground/60 text-ink-dim hover:text-ink"
              }`}
            >
              {name} ({count})
            </button>
          ))}
        </div>

        <div className="relative max-w-md">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter herbs, ores, dust, leather…"
            className="w-full rounded-lg border border-line bg-ground py-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-faint focus:border-gold/60 focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-raised">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-dim">No materials match that filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-rail/70 text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
                  <th className="py-3 pl-4 pr-2">Material</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Min Buyout</th>
                  <th className="px-3 py-3">Market Value</th>
                  <th className="px-3 py-3">vs 7d Avg</th>
                  <th className="px-3 py-3">AH Supply</th>
                  <th className="py-3 pl-2 pr-4 text-right">Recipes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {filtered.map((m) => (
                  <tr key={m.itemId} className="transition-colors hover:bg-panel/40">
                    <td className="py-2.5 pl-4 pr-2">
                      <Link href={`/items/${m.itemId}`} className="flex items-center gap-3 group">
                        {m.iconUrl ? (
                          <Image
                            src={m.iconUrl}
                            alt={m.name}
                            width={28}
                            height={28}
                            className="h-7 w-7 shrink-0 rounded border border-line-strong"
                          />
                        ) : (
                          <div className="h-7 w-7 shrink-0 rounded border border-line bg-ground" />
                        )}
                        <span className={`font-semibold group-hover:underline ${qualityColorClass(m.quality)}`}>
                          {m.name}
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ink-faint">{m.itemSubclass ?? "Trade Goods"}</td>
                    <td className="px-3 py-2.5">
                      <CoinValue copper={m.minBuyout} />
                    </td>
                    <td className="px-3 py-2.5">
                      <CoinValue copper={m.marketValue} />
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-xs font-semibold">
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
                          {m.pctVs7d < 0 ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
                          {m.pctVs7d > 0 ? "+" : ""}
                          {m.pctVs7d.toFixed(1)}%
                        </span>
                      ) : (
                        <span className="text-ink-faint">building 7d…</span>
                      )}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-xs text-ink-dim">
                      {m.totalQuantity.toLocaleString()}
                      <span className="ml-1 text-ink-faint">({m.numAuctions})</span>
                    </td>
                    <td className="font-mono-num py-2.5 pl-2 pr-4 text-right text-xs text-gold">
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
