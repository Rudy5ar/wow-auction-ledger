"use client";

import { useMemo, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatDateTime, formatGoldText } from "@/lib/format";
import type { PriceHistoryPoint } from "@/lib/profit/itemHistory";

type RangeOption = 1 | 7 | 30;

function formatAxisGold(copper: number): string {
  if (copper >= 10_000) return `${(copper / 10_000).toFixed(copper >= 100_000 ? 0 : 1)}g`;
  if (copper >= 100) return `${Math.round(copper / 100)}s`;
  return `${copper}c`;
}

function formatAxisTime(iso: string, range: RangeOption): string {
  const d = new Date(iso);
  if (range === 1) {
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-GB", { month: "short", day: "numeric" });
}

export function PriceTrendChart({
  history,
  compact = false,
}: {
  history: PriceHistoryPoint[];
  compact?: boolean;
}) {
  const [range, setRange] = useState<RangeOption>(7);

  const filtered = useMemo(() => {
    if (history.length === 0) return [];
    const latestMs = new Date(history[history.length - 1].recordedAt).getTime();
    const cutoff = latestMs - range * 86_400_000;
    const subset = history.filter((pt) => new Date(pt.recordedAt).getTime() >= cutoff);
    return subset.length > 0 ? subset : history;
  }, [history, range]);

  if (history.length < 2) {
    const only = history[0];
    return (
      <div className="rounded bg-inset p-4 text-xs text-ink-dim">
        <div className="font-semibold text-ink">Price history is warming up</div>
        <p className="mt-1 text-ink-faint">
          {only
            ? `First snapshot recorded ${formatDateTime(only.recordedAt)} (${formatGoldText(only.minBuyout)} buyout · ${only.totalQuantity.toLocaleString()} listed). Trend lines appear after two hourly snapshots.`
            : "No price history recorded for this item yet."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs text-ink-faint">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-gold" aria-hidden />
            Min Buyout
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-profit" aria-hidden />
            Market Value
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-sm bg-[#594c3f]" aria-hidden />
            AH Supply
          </span>
        </div>
        <div className="flex items-center gap-1 rounded bg-inset p-1 text-xs">
          {([1, 7, 30] as RangeOption[]).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRange(days)}
              aria-pressed={range === days}
              className={`ledger-interactive rounded px-2 py-1 font-medium ${
                range === days ? "bg-panel text-gold" : "text-ink-faint hover:text-ink"
              }`}
            >
              {days === 1 ? "24h" : `${days}d`}
            </button>
          ))}
        </div>
      </div>

      <div style={{ width: "100%", height: compact ? 200 : 300 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={filtered} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="buyoutFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#D9A441" stopOpacity={0.24} />
                <stop offset="95%" stopColor="#D9A441" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#312B24" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="recordedAt"
              tickFormatter={(v) => formatAxisTime(String(v), range)}
              stroke="#968B7B"
              tick={{ fontSize: 12 }}
              minTickGap={28}
              padding={{ left: 16, right: 16 }}
            />
            <YAxis
              yAxisId="price"
              tickFormatter={(v) => formatAxisGold(Number(v))}
              stroke="#968B7B"
              tick={{ fontSize: 12 }}
              width={56}
            />
            <YAxis
              yAxisId="qty"
              orientation="right"
              stroke="#6F6558"
              tick={{ fontSize: 12 }}
              width={44}
              hide={compact}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#1E1A16",
                border: "none",
                boxShadow: "0 12px 32px rgba(0, 0, 0, 0.55)",
                borderRadius: "6px",
                fontSize: "12px",
                color: "#F2ECE1",
              }}
              labelFormatter={(label) => formatDateTime(String(label))}
              formatter={(value, name) => {
                const num = Number(value);
                if (name === "totalQuantity") return [num.toLocaleString(), "AH Supply"];
                if (name === "minBuyout") return [formatGoldText(num), "Min Buyout"];
                if (name === "marketValue") return [formatGoldText(num), "Market Value"];
                return [String(value), String(name)];
              }}
            />
            <Bar
              yAxisId="qty"
              dataKey="totalQuantity"
              fill="#594C3F"
              opacity={0.5}
              radius={[2, 2, 0, 0]}
              maxBarSize={18}
            />
            <Area
              yAxisId="price"
              type="monotone"
              dataKey="minBuyout"
              stroke="#D9A441"
              strokeWidth={2}
              fill="url(#buyoutFill)"
              dot={false}
              activeDot={{ r: 4, fill: "#D9A441" }}
            />
            <Line
              yAxisId="price"
              type="monotone"
              dataKey="marketValue"
              stroke="#69B385"
              strokeWidth={1.75}
              strokeDasharray="4 3"
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
