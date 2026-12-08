import "server-only";

import { DEFAULT_AH_ID } from "@/lib/blizzard/client";
import { fetchDb2CooldownHoursByRecipeId } from "@/lib/blizzard/wagoDb2";
import { getSupabaseClient } from "@/lib/supabase";

export interface MarketMeta {
  ahId: number;
  rulesetId: number;
  rulesetName: string;
  faction: string;
  ahCutBps: number;
  lastIngestedAt: string | null;
}

export interface ReagentCostLine {
  itemId: number;
  itemName: string;
  quality: string;
  iconUrl: string | null;
  quantity: number;
  unitCost: number | null;
  lineCost: number | null;
  source: "ah" | "vendor" | "craft" | "missing";
  ahBuyout: number | null;
  vendorPrice: number | null;
  craftAlternative: {
    recipeId: number;
    recipeName: string;
    professionName: string;
    unitCraftCost: number;
    savingsPerUnit: number;
  } | null;
  supply: number;
  pctVs7d: number | null;
}

export interface CraftProfitRow {
  recipeId: number;
  recipeName: string;
  professionId: number;
  professionName: string;
  categoryName: string | null;
  craftedItemId: number;
  craftedItemName: string;
  craftedQuality: string;
  iconUrl: string | null;
  craftedQty: number;
  requiredSkill: number;
  yellowSkill: number | null;
  greySkill: number | null;
  outputBuyout: number | null;
  outputMarketValue: number | null;
  outputAvg7d: number | null;
  outputPctVs7d: number | null;
  outputSupply: number;
  outputAuctions: number;
  ahReagentCost: number | null;
  smartReagentCost: number | null;
  usesCraftChain: boolean;
  grossRevenue: number | null;
  ahCut: number | null;
  netProfit: number | null;
  roiPct: number | null;
  missingReagents: number;
  spikeWarning: boolean;
  isCooldown: boolean;
  cooldownHours: number | null;
  liquidity: "high" | "medium" | "low";
  reagents: ReagentCostLine[];
}

export interface MaterialMoverRow {
  itemId: number;
  name: string;
  quality: string;
  itemSubclass: string | null;
  iconUrl: string | null;
  minBuyout: number;
  marketValue: number;
  avg7d: number | null;
  pctVs7d: number | null;
  totalQuantity: number;
  numAuctions: number;
  usedInRecipes: number;
}

export interface DashboardPayload {
  market: MarketMeta;
  recipes: CraftProfitRow[];
  materialDeals: MaterialMoverRow[];
  stats: {
    totalRecipes: number;
    profitableRecipes: number;
    pricedItems: number;
    topProfitCopper: number;
  };
}

interface ItemRow {
  id: number;
  name: string;
  quality: string;
  item_class: string | null;
  item_subclass: string | null;
  icon_url: string | null;
  purchase_price: number;
  sell_price: number;
  is_vendor_item: boolean;
}

interface RecipeRow {
  id: number;
  profession_id: number;
  profession_name: string;
  category_name: string | null;
  name: string;
  crafted_item_id: number | null;
  crafted_qty_min: number;
  crafted_qty_max: number;
  required_skill: number;
  yellow_skill: number | null;
  grey_skill: number | null;
  icon_url: string | null;
}

interface ReagentRow {
  recipe_id: number;
  item_id: number;
  quantity: number;
}

interface PriceRow {
  item_id: number;
  min_buyout: number;
  market_value: number;
  median_price: number;
  total_quantity: number;
  num_auctions: number;
  is_commodity: boolean;
  avg_7d: number | null;
  pct_vs_7d: number | null;
  snapshot_at: string;
}

async function fetchAllRows<T>(
  queryBuilder: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const PAGE = 1000;
  const out: T[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await queryBuilder(offset, offset + PAGE - 1);
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    out.push(...batch);
    if (batch.length < PAGE) break;
    offset += PAGE;
  }
  return out;
}

export async function getCraftingDashboard(ahId: number = DEFAULT_AH_ID): Promise<DashboardPayload> {
  const supabase = getSupabaseClient();

  const [marketRes, recipes, reagents, items, prices, cooldownHoursByRecipeId] = await Promise.all([
    supabase
      .from("markets")
      .select("ah_id, ruleset_id, ruleset_name, faction, ah_cut_bps, last_ingested_at")
      .eq("ah_id", ahId)
      .single(),
    fetchAllRows<RecipeRow>((from, to) =>
      supabase
        .from("recipes")
        .select(
          "id, profession_id, profession_name, category_name, name, crafted_item_id, crafted_qty_min, crafted_qty_max, required_skill, yellow_skill, grey_skill, icon_url",
        )
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllRows<ReagentRow>((from, to) =>
      supabase
        .from("recipe_reagents")
        .select("recipe_id, item_id, quantity")
        .order("recipe_id", { ascending: true })
        .range(from, to),
    ),
    fetchAllRows<ItemRow>((from, to) =>
      supabase
        .from("items")
        .select(
          "id, name, quality, item_class, item_subclass, icon_url, purchase_price, sell_price, is_vendor_item",
        )
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllRows<PriceRow>((from, to) =>
      supabase
        .from("item_prices_latest")
        .select(
          "item_id, min_buyout, market_value, median_price, total_quantity, num_auctions, is_commodity, avg_7d, pct_vs_7d, snapshot_at",
        )
        .eq("ah_id", ahId)
        .order("item_id", { ascending: true })
        .range(from, to),
    ),
    fetchDb2CooldownHoursByRecipeId(),
  ]);

  const market: MarketMeta = marketRes.data
    ? {
        ahId: marketRes.data.ah_id,
        rulesetId: marketRes.data.ruleset_id,
        rulesetName: marketRes.data.ruleset_name,
        faction: marketRes.data.faction,
        ahCutBps: marketRes.data.ah_cut_bps,
        lastIngestedAt: marketRes.data.last_ingested_at,
      }
    : {
        ahId,
        rulesetId: 2,
        rulesetName: "Normal (PvE)",
        faction: "alliance",
        ahCutBps: 500,
        lastIngestedAt: null,
      };

  const itemById = new Map<number, ItemRow>(items.map((item) => [item.id, item]));
  const priceByItemId = new Map<number, PriceRow>(prices.map((p) => [p.item_id, p]));

  const reagentsByRecipe = new Map<number, ReagentRow[]>();
  const recipeUseCountByItem = new Map<number, number>();
  for (const r of reagents) {
    const list = reagentsByRecipe.get(r.recipe_id) ?? [];
    list.push(r);
    reagentsByRecipe.set(r.recipe_id, list);
    recipeUseCountByItem.set(r.item_id, (recipeUseCountByItem.get(r.item_id) ?? 0) + 1);
  }

  // First pass: direct AH/vendor cost per crafted item so multi-step crafts (e.g. Ore -> Bar -> Item) know when crafting is cheaper.
  function baseUnitCost(itemId: number): { cost: number | null; source: "ah" | "vendor" | "missing" } {
    const meta = itemById.get(itemId);
    const price = priceByItemId.get(itemId);
    const ahCost = price?.min_buyout ?? null;
    const vendorCost =
      meta?.is_vendor_item && meta.purchase_price > 0 ? Number(meta.purchase_price) : null;

    if (vendorCost !== null && (ahCost === null || vendorCost <= ahCost)) {
      return { cost: vendorCost, source: "vendor" };
    }
    if (ahCost !== null) {
      return { cost: Number(ahCost), source: "ah" };
    }
    if (vendorCost !== null) {
      return { cost: vendorCost, source: "vendor" };
    }
    return { cost: null, source: "missing" };
  }

  const cheapestIntermediateCraft = new Map<
    number,
    {
      recipeId: number;
      recipeName: string;
      professionName: string;
      unitCost: number;
      reagentIds: Set<number>;
    }
  >();

  for (const recipe of recipes) {
    if (!recipe.crafted_item_id) continue;
    const rList = reagentsByRecipe.get(recipe.id) ?? [];
    if (rList.length === 0) continue;

    let total = 0;
    let complete = true;
    for (const r of rList) {
      const base = baseUnitCost(r.item_id);
      if (base.cost === null) {
        complete = false;
        break;
      }
      total += base.cost * r.quantity;
    }
    if (!complete) continue;

    const avgQty = Math.max(0.1, (Number(recipe.crafted_qty_min) + Number(recipe.crafted_qty_max)) / 2);
    const unitCost = Math.round(total / avgQty);
    const existing = cheapestIntermediateCraft.get(recipe.crafted_item_id);
    if (!existing || unitCost < existing.unitCost) {
      cheapestIntermediateCraft.set(recipe.crafted_item_id, {
        recipeId: recipe.id,
        recipeName: recipe.name,
        professionName: recipe.profession_name,
        unitCost,
        reagentIds: new Set(rList.map((r) => r.item_id)),
      });
    }
  }

  const craftRows: CraftProfitRow[] = [];

  for (const recipe of recipes) {
    if (!recipe.crafted_item_id) continue;
    const craftedItem = itemById.get(recipe.crafted_item_id);
    if (!craftedItem) continue;

    const rList = reagentsByRecipe.get(recipe.id) ?? [];
    if (rList.length === 0) continue;

    let ahTotal = 0;
    let smartTotal = 0;
    let missingReagents = 0;
    let usesCraftChain = false;

    const reagentLines: ReagentCostLine[] = rList.map((r) => {
      const meta = itemById.get(r.item_id);
      const price = priceByItemId.get(r.item_id);
      const base = baseUnitCost(r.item_id);
      const inter = cheapestIntermediateCraft.get(r.item_id);

      let chosenUnit = base.cost;
      let source: ReagentCostLine["source"] = base.source;
      let craftAlternative: ReagentCostLine["craftAlternative"] = null;

      if (
        inter &&
        inter.recipeId !== recipe.id &&
        !inter.reagentIds.has(recipe.crafted_item_id!) &&
        base.source !== "vendor" &&
        (base.cost === null || inter.unitCost < base.cost)
      ) {
        craftAlternative = {
          recipeId: inter.recipeId,
          recipeName: inter.recipeName,
          professionName: inter.professionName,
          unitCraftCost: inter.unitCost,
          savingsPerUnit: base.cost !== null ? base.cost - inter.unitCost : 0,
        };
        chosenUnit = inter.unitCost;
        source = "craft";
        usesCraftChain = true;
      }

      if (chosenUnit === null) {
        missingReagents += 1;
      } else {
        smartTotal += chosenUnit * r.quantity;
        ahTotal += (base.cost ?? chosenUnit) * r.quantity;
      }

      return {
        itemId: r.item_id,
        itemName: meta?.name ?? `Item #${r.item_id}`,
        quality: meta?.quality ?? "COMMON",
        iconUrl: meta?.icon_url ?? null,
        quantity: r.quantity,
        unitCost: chosenUnit,
        lineCost: chosenUnit !== null ? chosenUnit * r.quantity : null,
        source,
        ahBuyout: price ? Number(price.min_buyout) : null,
        vendorPrice:
          meta?.is_vendor_item && meta.purchase_price > 0 ? Number(meta.purchase_price) : null,
        craftAlternative,
        supply: price?.total_quantity ?? 0,
        pctVs7d: price?.pct_vs_7d !== null && price?.pct_vs_7d !== undefined ? Number(price.pct_vs_7d) : null,
      };
    });

    const outputPrice = priceByItemId.get(recipe.crafted_item_id);
    const outputBuyout = outputPrice ? Number(outputPrice.min_buyout) : null;
    const outputMarketValue = outputPrice ? Number(outputPrice.market_value) : null;
    const outputAvg7d = outputPrice?.avg_7d ? Number(outputPrice.avg_7d) : null;
    const outputPctVs7d =
      outputPrice?.pct_vs_7d !== null && outputPrice?.pct_vs_7d !== undefined
        ? Number(outputPrice.pct_vs_7d)
        : null;
    const outputSupply = outputPrice?.total_quantity ?? 0;
    const outputAuctions = outputPrice?.num_auctions ?? 0;

    const craftedQty =
      (Number(recipe.crafted_qty_min) + Number(recipe.crafted_qty_max)) / 2;

    const smartReagentCost = missingReagents === 0 ? Math.round(smartTotal) : null;
    const ahReagentCost = missingReagents === 0 ? Math.round(ahTotal) : null;

    // Conservative realistic sale estimate: min_buyout (since you must undercut or match lowest buyout to sell fast).
    const saleUnit = outputBuyout;
    const grossRevenue = saleUnit !== null ? Math.round(saleUnit * craftedQty) : null;
    const ahCut =
      grossRevenue !== null ? Math.round((grossRevenue * market.ahCutBps) / 10_000) : null;
    const netProfit =
      grossRevenue !== null && ahCut !== null && smartReagentCost !== null
        ? grossRevenue - ahCut - smartReagentCost
        : null;
    const roiPct =
      netProfit !== null && smartReagentCost !== null && smartReagentCost > 0
        ? Math.round((netProfit / smartReagentCost) * 1000) / 10
        : null;

    // Flag suspicious thin-market spike (>40% above 7d avg, or buyout > 1.8x market value with <= 3 auctions)
    const spikeWarning =
      (outputPctVs7d !== null && outputPctVs7d >= 40) ||
      (outputAuctions > 0 &&
        outputAuctions <= 2 &&
        outputBuyout !== null &&
        outputMarketValue !== null &&
        outputBuyout >= outputMarketValue * 1.6);

    const liquidity: CraftProfitRow["liquidity"] =
      outputAuctions >= 15 || outputSupply >= 80
        ? "high"
        : outputAuctions >= 4 || outputSupply >= 15
          ? "medium"
          : "low";

    const cooldownHours = cooldownHoursByRecipeId.get(recipe.id) ?? null;

    craftRows.push({
      recipeId: recipe.id,
      recipeName: recipe.name,
      professionId: recipe.profession_id,
      professionName: recipe.profession_name,
      categoryName: recipe.category_name,
      craftedItemId: recipe.crafted_item_id,
      craftedItemName: craftedItem.name,
      craftedQuality: craftedItem.quality,
      iconUrl: craftedItem.icon_url ?? recipe.icon_url,
      craftedQty,
      requiredSkill: recipe.required_skill ?? 1,
      yellowSkill: recipe.yellow_skill ?? null,
      greySkill: recipe.grey_skill ?? null,
      outputBuyout,
      outputMarketValue,
      outputAvg7d,
      outputPctVs7d,
      outputSupply,
      outputAuctions,
      ahReagentCost,
      smartReagentCost,
      usesCraftChain,
      grossRevenue,
      ahCut,
      netProfit,
      roiPct,
      missingReagents,
      spikeWarning,
      isCooldown: cooldownHours !== null,
      cooldownHours,
      liquidity,
      reagents: reagentLines,
    });
  }

  // Sort by netProfit descending (non-null first)
  craftRows.sort((a, b) => {
    const aVal = a.netProfit ?? Number.NEGATIVE_INFINITY;
    const bVal = b.netProfit ?? Number.NEGATIVE_INFINITY;
    if (bVal !== aVal) return bVal - aVal;
    return b.outputAuctions - a.outputAuctions;
  });

  // Build Material Movers list (reagents used in recipes, sorted by biggest discount vs 7d avg, or volume if no 7d yet)
  const materialDeals: MaterialMoverRow[] = [];
  for (const [itemId, usedCount] of recipeUseCountByItem) {
    const meta = itemById.get(itemId);
    const price = priceByItemId.get(itemId);
    if (!meta || !price || meta.is_vendor_item) continue;
    materialDeals.push({
      itemId,
      name: meta.name,
      quality: meta.quality,
      itemSubclass: meta.item_subclass,
      iconUrl: meta.icon_url,
      minBuyout: Number(price.min_buyout),
      marketValue: Number(price.market_value),
      avg7d: price.avg_7d ? Number(price.avg_7d) : null,
      pctVs7d: price.pct_vs_7d !== null && price.pct_vs_7d !== undefined ? Number(price.pct_vs_7d) : null,
      totalQuantity: price.total_quantity,
      numAuctions: price.num_auctions,
      usedInRecipes: usedCount,
    });
  }

  materialDeals.sort((a, b) => {
    const aHas = a.pctVs7d !== null;
    const bHas = b.pctVs7d !== null;
    if (aHas && bHas && a.pctVs7d !== b.pctVs7d) {
      return (a.pctVs7d as number) - (b.pctVs7d as number);
    }
    return b.numAuctions - a.numAuctions;
  });

  const profitable = craftRows.filter((r) => (r.netProfit ?? 0) > 0);

  return {
    market,
    recipes: craftRows,
    materialDeals: materialDeals.slice(0, 120),
    stats: {
      totalRecipes: craftRows.length,
      profitableRecipes: profitable.length,
      pricedItems: prices.length,
      topProfitCopper: profitable[0]?.netProfit ?? 0,
    },
  };
}
