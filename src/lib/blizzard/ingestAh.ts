import "server-only";

import {
  blizzardFetch,
  DEFAULT_AH_ID,
  FOREVER_DYNAMIC_NS,
} from "@/lib/blizzard/client";
import { getSupabaseClient } from "@/lib/supabase";

interface RawCommodityAuction {
  id: number;
  item: { id: number };
  quantity: number;
  unit_price: number;
  time_left?: string;
}

interface RawItemAuction {
  id: number;
  item: { id: number };
  quantity?: number;
  buyout?: number;
  bid?: number;
  time_left?: string;
}

interface AggregatedPriceRow {
  item_id: number;
  min_buyout: number;
  market_value: number;
  median_price: number;
  total_quantity: number;
  num_auctions: number;
  is_commodity: boolean;
}

interface ItemBucket {
  isCommodity: boolean;
  totalQty: number;
  numAuctions: number;
  entries: Array<{ price: number; qty: number }>;
}

function summarizeBucket(itemId: number, bucket: ItemBucket): AggregatedPriceRow | null {
  if (bucket.entries.length === 0 || bucket.totalQty <= 0) return null;

  bucket.entries.sort((a, b) => a.price - b.price);
  const minBuyout = bucket.entries[0].price;

  // Weighted average of the cheapest 15% of volume (minimum 1 unit) — smooths 1-unit snipes & ignores troll listings.
  const mvTargetQty = Math.max(1, Math.ceil(bucket.totalQty * 0.15));
  let taken = 0;
  let weightedSum = 0;
  for (const entry of bucket.entries) {
    const take = Math.min(entry.qty, mvTargetQty - taken);
    weightedSum += entry.price * take;
    taken += take;
    if (taken >= mvTargetQty) break;
  }
  const marketValue = Math.max(1, Math.round(weightedSum / Math.max(1, taken)));

  // Volume-weighted median (50th percentile)
  const medianTarget = Math.ceil(bucket.totalQty * 0.5);
  let seen = 0;
  let medianPrice = minBuyout;
  for (const entry of bucket.entries) {
    seen += entry.qty;
    if (seen >= medianTarget) {
      medianPrice = entry.price;
      break;
    }
  }

  return {
    item_id: itemId,
    min_buyout: minBuyout,
    market_value: marketValue,
    median_price: medianPrice,
    total_quantity: bucket.totalQty,
    num_auctions: bucket.numAuctions,
    is_commodity: bucket.isCommodity,
  };
}

export interface IngestAhResult {
  ok: boolean;
  skipped?: boolean;
  ahId: number;
  lastModified: string | null;
  auctionsCount: number;
  itemsPriced: number;
  historyRecorded: number;
  durationMs: number;
}

export async function ingestMarketAh(
  ahId: number = DEFAULT_AH_ID,
  options?: { force?: boolean },
): Promise<IngestAhResult> {
  const startedAt = Date.now();
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    throw new Error("Missing CRON_SECRET");
  }

  const supabase = getSupabaseClient();
  const { data: market, error: marketError } = await supabase
    .from("markets")
    .select("ah_id, ruleset_id, last_modified_header")
    .eq("ah_id", ahId)
    .single();

  if (marketError || !market) {
    throw new Error(`Unknown market ah_id=${ahId}: ${marketError?.message ?? "not found"}`);
  }

  const rulesetId = market.ruleset_id;

  // Fetch commodities + non-commodity item auctions in parallel (1 bulk request each).
  const [commRes, itemRes] = await Promise.all([
    blizzardFetch<{ auctions?: RawCommodityAuction[] }>(
      `/data/wow/ruleset/${rulesetId}/auctions/${ahId}/commodities`,
      FOREVER_DYNAMIC_NS,
      { timeoutMs: 35_000 },
    ),
    blizzardFetch<{ auctions?: RawItemAuction[] }>(
      `/data/wow/ruleset/${rulesetId}/auctions/${ahId}`,
      FOREVER_DYNAMIC_NS,
      { timeoutMs: 35_000 },
    ),
  ]);

  const lastModified = commRes.lastModified ?? itemRes.lastModified;
  if (!options?.force && lastModified && market.last_modified_header === lastModified) {
    return {
      ok: true,
      skipped: true,
      ahId,
      lastModified,
      auctionsCount: 0,
      itemsPriced: 0,
      historyRecorded: 0,
      durationMs: Date.now() - startedAt,
    };
  }

  const buckets = new Map<number, ItemBucket>();
  const commAuctions = commRes.data.auctions ?? [];
  const itemAuctions = itemRes.data.auctions ?? [];

  for (const auction of commAuctions) {
    const itemId = auction.item?.id;
    const price = auction.unit_price;
    const qty = Math.max(1, auction.quantity ?? 1);
    if (!itemId || !Number.isFinite(price) || price <= 0) continue;

    let bucket = buckets.get(itemId);
    if (!bucket) {
      bucket = { isCommodity: true, totalQty: 0, numAuctions: 0, entries: [] };
      buckets.set(itemId, bucket);
    }
    bucket.totalQty += qty;
    bucket.numAuctions += 1;
    bucket.entries.push({ price, qty });
  }

  for (const auction of itemAuctions) {
    const itemId = auction.item?.id;
    const buyout = auction.buyout ?? 0;
    const qty = Math.max(1, auction.quantity ?? 1);
    if (!itemId || !Number.isFinite(buyout) || buyout <= 0) continue;
    const unitPrice = Math.max(1, Math.round(buyout / qty));

    let bucket = buckets.get(itemId);
    if (!bucket) {
      bucket = { isCommodity: false, totalQty: 0, numAuctions: 0, entries: [] };
      buckets.set(itemId, bucket);
    }
    bucket.totalQty += qty;
    bucket.numAuctions += 1;
    bucket.entries.push({ price: unitPrice, qty });
  }

  const aggregated: AggregatedPriceRow[] = [];
  for (const [itemId, bucket] of buckets) {
    const row = summarizeBucket(itemId, bucket);
    if (row) aggregated.push(row);
  }

  // Record hourly history for all items referenced by our recipes/reagents PLUS top 1,000 most liquid commodities.
  const [{ data: recipeOutputs }, { data: recipeInputs }] = await Promise.all([
    supabase.from("recipes").select("crafted_item_id").not("crafted_item_id", "is", null),
    supabase.from("recipe_reagents").select("item_id"),
  ]);

  const historySet = new Set<number>();
  for (const row of recipeOutputs ?? []) {
    if (typeof row.crafted_item_id === "number") historySet.add(row.crafted_item_id);
  }
  for (const row of recipeInputs ?? []) {
    if (typeof row.item_id === "number") historySet.add(row.item_id);
  }

  const topCommodities = aggregated
    .filter((row) => row.is_commodity)
    .sort((a, b) => b.num_auctions - a.num_auctions)
    .slice(0, 1000);
  for (const row of topCommodities) {
    historySet.add(row.item_id);
  }

  const durationMs = Date.now() - startedAt;
  const totalAuctions = commAuctions.length + itemAuctions.length;

  const { data: rpcResult, error: rpcError } = await supabase.rpc("ingest_wow_ah_snapshot", {
    p_secret: cronSecret,
    p_ah_id: ahId,
    p_last_modified: lastModified,
    p_auctions_count: totalAuctions,
    p_duration_ms: durationMs,
    p_prices: aggregated,
    p_history_item_ids: [...historySet],
  });

  if (rpcError) {
    throw new Error(`ingest_wow_ah_snapshot failed: ${rpcError.message}`);
  }

  const summary = (rpcResult ?? {}) as { upserted?: number; history?: number };

  return {
    ok: true,
    skipped: false,
    ahId,
    lastModified,
    auctionsCount: totalAuctions,
    itemsPriced: summary.upserted ?? aggregated.length,
    historyRecorded: summary.history ?? 0,
    durationMs: Date.now() - startedAt,
  };
}
