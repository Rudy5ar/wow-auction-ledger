import "server-only";

import { DEFAULT_AH_ID } from "@/lib/blizzard/client";
import { getSupabaseClient } from "@/lib/supabase";

export interface PriceHistoryPoint {
  recordedAt: string;
  minBuyout: number;
  marketValue: number;
  totalQuantity: number;
  numAuctions: number;
}

export interface ItemDetailPayload {
  item: {
    id: number;
    name: string;
    quality: string;
    itemClass: string | null;
    itemSubclass: string | null;
    iconUrl: string | null;
    purchasePrice: number;
    sellPrice: number;
    isVendorItem: boolean;
    description: string | null;
  };
  latest: {
    minBuyout: number;
    marketValue: number;
    medianPrice: number;
    totalQuantity: number;
    numAuctions: number;
    avg7d: number | null;
    pctVs7d: number | null;
    snapshotAt: string;
  } | null;
  history: PriceHistoryPoint[];
  craftedBy: Array<{
    recipeId: number;
    recipeName: string;
    professionName: string;
    craftedQty: number;
  }>;
  usedIn: Array<{
    recipeId: number;
    recipeName: string;
    professionName: string;
    quantity: number;
    craftedItemId: number | null;
  }>;
}

export async function getItemDetailWithHistory(
  itemId: number,
  days = 30,
  ahId: number = DEFAULT_AH_ID,
): Promise<ItemDetailPayload | null> {
  const supabase = getSupabaseClient();
  const cutoffIso = new Date(Date.now() - Math.min(35, Math.max(1, days)) * 86_400_000).toISOString();

  const [itemRes, latestRes, historyRes, craftedByRes, usedInRes] = await Promise.all([
    supabase
      .from("items")
      .select(
        "id, name, quality, item_class, item_subclass, icon_url, purchase_price, sell_price, is_vendor_item, description",
      )
      .eq("id", itemId)
      .maybeSingle(),
    supabase
      .from("item_prices_latest")
      .select(
        "min_buyout, market_value, median_price, total_quantity, num_auctions, avg_7d, pct_vs_7d, snapshot_at",
      )
      .eq("ah_id", ahId)
      .eq("item_id", itemId)
      .maybeSingle(),
    supabase
      .from("item_price_history")
      .select("recorded_at, min_buyout, market_value, total_quantity, num_auctions")
      .eq("ah_id", ahId)
      .eq("item_id", itemId)
      .gte("recorded_at", cutoffIso)
      .order("recorded_at", { ascending: true })
      .limit(800),
    supabase
      .from("recipes")
      .select("id, name, profession_name, crafted_qty_min, crafted_qty_max")
      .eq("crafted_item_id", itemId),
    supabase
      .from("recipe_reagents")
      .select("recipe_id, quantity, recipes(id, name, profession_name, crafted_item_id)")
      .eq("item_id", itemId)
      .limit(40),
  ]);

  if (!itemRes.data) return null;

  const usedIn = (usedInRes.data ?? [])
    .map((row) => {
      const rec = Array.isArray(row.recipes) ? row.recipes[0] : row.recipes;
      if (!rec) return null;
      return {
        recipeId: rec.id as number,
        recipeName: rec.name as string,
        professionName: rec.profession_name as string,
        quantity: row.quantity as number,
        craftedItemId: (rec.crafted_item_id as number | null) ?? null,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return {
    item: {
      id: itemRes.data.id,
      name: itemRes.data.name,
      quality: itemRes.data.quality,
      itemClass: itemRes.data.item_class,
      itemSubclass: itemRes.data.item_subclass,
      iconUrl: itemRes.data.icon_url,
      purchasePrice: Number(itemRes.data.purchase_price),
      sellPrice: Number(itemRes.data.sell_price),
      isVendorItem: Boolean(itemRes.data.is_vendor_item),
      description: itemRes.data.description,
    },
    latest: latestRes.data
      ? {
          minBuyout: Number(latestRes.data.min_buyout),
          marketValue: Number(latestRes.data.market_value),
          medianPrice: Number(latestRes.data.median_price),
          totalQuantity: latestRes.data.total_quantity,
          numAuctions: latestRes.data.num_auctions,
          avg7d: latestRes.data.avg_7d ? Number(latestRes.data.avg_7d) : null,
          pctVs7d:
            latestRes.data.pct_vs_7d !== null && latestRes.data.pct_vs_7d !== undefined
              ? Number(latestRes.data.pct_vs_7d)
              : null,
          snapshotAt: latestRes.data.snapshot_at,
        }
      : null,
    history: (historyRes.data ?? []).map((row) => ({
      recordedAt: row.recorded_at,
      minBuyout: Number(row.min_buyout),
      marketValue: Number(row.market_value),
      totalQuantity: row.total_quantity,
      numAuctions: row.num_auctions,
    })),
    craftedBy: (craftedByRes.data ?? []).map((rec) => ({
      recipeId: rec.id,
      recipeName: rec.name,
      professionName: rec.profession_name,
      craftedQty: (Number(rec.crafted_qty_min) + Number(rec.crafted_qty_max)) / 2,
    })),
    usedIn,
  };
}
