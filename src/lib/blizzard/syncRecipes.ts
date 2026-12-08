import "server-only";

import {
  blizzardFetch,
  CRAFTING_PROFESSIONS,
  FOREVER_STATIC_NS,
  KNOWN_VENDOR_REAGENT_IDS,
} from "@/lib/blizzard/client";
import {
  fetchDb2ItemUseConversions,
  fetchDb2ProfessionRecipes,
} from "@/lib/blizzard/wagoDb2";
import { getSupabaseClient } from "@/lib/supabase";

interface RawProfessionDetail {
  id: number;
  name: string;
  skill_tiers?: Array<{ id: number; name: string }>;
}

interface RawSkillTierDetail {
  id: number;
  name: string;
  categories?: Array<{
    name: string;
    recipes?: Array<{ id: number; name: string }>;
  }>;
}

interface RawRecipeDetail {
  id: number;
  name: string;
  crafted_item?: { id: number; name: string };
  crafted_quantity?: { value?: number; minimum?: number; maximum?: number };
  reagents?: Array<{
    reagent: { id: number; name: string };
    quantity: number;
  }>;
}

interface RawItemDetail {
  id: number;
  name: string;
  quality?: { type?: string };
  item_class?: { name?: string };
  item_subclass?: { name?: string };
  purchase_price?: number;
  sell_price?: number;
  is_stackable?: boolean;
  preview_item?: {
    spells?: Array<{ description?: string }>;
  };
}

interface RawItemMedia {
  assets?: Array<{ key?: string; value?: string }>;
}

async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await fn(items[idx]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

export interface SyncProfessionResult {
  professionId: number;
  professionName: string;
  recipesSynced: number;
  itemsSynced: number;
  reagentsSynced: number;
  durationMs: number;
}

interface NormalizedRecipeInput {
  id: number;
  professionId: number;
  professionName: string;
  categoryName: string;
  name: string;
  craftedItemId: number;
  craftedQtyMin: number;
  craftedQtyMax: number;
  reagents: Array<{ itemId: number; quantity: number }>;
}

async function upsertNormalizedCatalog(
  cronSecret: string,
  recipes: NormalizedRecipeInput[],
  summaryMeta: { professionId: number; professionName: string },
  startedAt: number,
): Promise<SyncProfessionResult> {
  const itemIdsSet = new Set<number>();
  for (const rec of recipes) {
    itemIdsSet.add(rec.craftedItemId);
    for (const r of rec.reagents) {
      itemIdsSet.add(r.itemId);
    }
  }

  const supabase = getSupabaseClient();
  const allItemIds = [...itemIdsSet];

  // Skip fetching item metadata + media for items already synced in Supabase.
  const { data: existingItems } = await supabase
    .from("items")
    .select("id, icon_url")
    .in("id", allItemIds.length > 0 ? allItemIds : [-1]);
  const existingSet = new Set(
    (existingItems ?? []).filter((row) => Boolean(row.icon_url)).map((row) => row.id),
  );
  const missingItemIds = allItemIds.filter((id) => !existingSet.has(id));

  const fetchedItems = await mapConcurrent(missingItemIds, 16, async (itemId) => {
    try {
      const [{ data: item }, mediaRes] = await Promise.all([
        blizzardFetch<RawItemDetail>(`/data/wow/item/${itemId}`, FOREVER_STATIC_NS),
        blizzardFetch<RawItemMedia>(`/data/wow/media/item/${itemId}`, FOREVER_STATIC_NS).catch(
          () => null,
        ),
      ]);
      const iconUrl =
        mediaRes?.data.assets?.find((a) => a.key === "icon")?.value ?? null;
      const description =
        item.preview_item?.spells
          ?.map((s) => s.description)
          .filter(Boolean)
          .join(" ") || null;
      return {
        id: item.id,
        name: item.name,
        quality: item.quality?.type ?? "COMMON",
        item_class: item.item_class?.name ?? null,
        item_subclass: item.item_subclass?.name ?? null,
        icon_url: iconUrl,
        purchase_price: item.purchase_price ?? 0,
        sell_price: item.sell_price ?? 0,
        is_vendor_item: KNOWN_VENDOR_REAGENT_IDS.has(item.id),
        is_stackable: item.is_stackable ?? true,
        description,
      };
    } catch {
      return null;
    }
  });

  const itemPayload = fetchedItems.filter((x): x is NonNullable<typeof x> => x !== null);
  const validItemIds = new Set<number>([
    ...existingSet,
    ...itemPayload.map((item) => item.id),
  ]);

  const iconByItemId = new Map<number, string | null>();
  for (const existing of existingItems ?? []) {
    iconByItemId.set(existing.id, existing.icon_url);
  }
  for (const item of itemPayload) {
    iconByItemId.set(item.id, item.icon_url);
  }

  const recipePayload = recipes
    .filter((rec) => validItemIds.has(rec.craftedItemId))
    .map((rec) => ({
      id: rec.id,
      profession_id: rec.professionId,
      profession_name: rec.professionName,
      category_name: rec.categoryName,
      name: rec.name,
      crafted_item_id: rec.craftedItemId,
      crafted_qty_min: rec.craftedQtyMin,
      crafted_qty_max: rec.craftedQtyMax,
      icon_url: iconByItemId.get(rec.craftedItemId) ?? null,
    }));

  const validRecipeIdSet = new Set(recipePayload.map((r) => r.id));
  const reagentPayload: Array<{ recipe_id: number; item_id: number; quantity: number }> = [];
  for (const rec of recipes) {
    if (!validRecipeIdSet.has(rec.id)) continue;
    const byReagent = new Map<number, number>();
    for (const r of rec.reagents) {
      if (!r.itemId || !validItemIds.has(r.itemId)) continue;
      byReagent.set(r.itemId, (byReagent.get(r.itemId) ?? 0) + Math.max(1, r.quantity ?? 1));
    }
    for (const [itemId, quantity] of byReagent) {
      reagentPayload.push({ recipe_id: rec.id, item_id: itemId, quantity });
    }
  }

  const { data: rpcRes, error: rpcError } = await supabase.rpc("upsert_wow_catalog", {
    p_secret: cronSecret,
    p_items: itemPayload,
    p_recipes: recipePayload,
    p_reagents: reagentPayload,
  });

  if (rpcError) {
    throw new Error(`upsert_wow_catalog failed: ${rpcError.message}`);
  }

  const counts = (rpcRes ?? {}) as { items?: number; recipes?: number; reagents?: number };

  return {
    professionId: summaryMeta.professionId,
    professionName: summaryMeta.professionName,
    recipesSynced: counts.recipes ?? recipePayload.length,
    itemsSynced: counts.items ?? itemPayload.length,
    reagentsSynced: counts.reagents ?? reagentPayload.length,
    durationMs: Date.now() - startedAt,
  };
}

export async function syncProfessionCatalog(professionId: number): Promise<SyncProfessionResult> {
  const startedAt = Date.now();
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) throw new Error("Missing CRON_SECRET");

  const profMeta = CRAFTING_PROFESSIONS.find((p) => p.id === professionId);
  if (!profMeta) {
    throw new Error(`Unsupported professionId=${professionId}`);
  }

  const normalized: NormalizedRecipeInput[] = [];

  try {
    const { data: profDetail } = await blizzardFetch<RawProfessionDetail>(
      `/data/wow/profession/${professionId}`,
      FOREVER_STATIC_NS,
    );

    const recipeStubs: Array<{ id: number; name: string; categoryName: string }> = [];
    const seenRecipeIds = new Set<number>();

    for (const tier of profDetail.skill_tiers ?? []) {
      const { data: tierDetail } = await blizzardFetch<RawSkillTierDetail>(
        `/data/wow/profession/${professionId}/skill-tier/${tier.id}`,
        FOREVER_STATIC_NS,
      );
      for (const cat of tierDetail.categories ?? []) {
        for (const rec of cat.recipes ?? []) {
          if (!rec.id || seenRecipeIds.has(rec.id)) continue;
          seenRecipeIds.add(rec.id);
          recipeStubs.push({ id: rec.id, name: rec.name, categoryName: cat.name });
        }
      }
    }

    // Fetch full recipe details concurrently (Blizzard allows 100 req/s; 16 workers is super fast & safe).
    const recipeDetails = await mapConcurrent(recipeStubs, 16, async (stub) => {
      try {
        const { data } = await blizzardFetch<RawRecipeDetail>(
          `/data/wow/recipe/${stub.id}`,
          FOREVER_STATIC_NS,
        );
        return { stub, data };
      } catch {
        return null;
      }
    });

    for (const entry of recipeDetails) {
      if (!entry || !entry.data.crafted_item?.id || !(entry.data.reagents?.length ?? 0)) continue;
      const cq = entry.data.crafted_quantity;
      const minQty = cq?.minimum ?? cq?.value ?? 1;
      const maxQty = cq?.maximum ?? cq?.value ?? minQty;
      normalized.push({
        id: entry.data.id,
        professionId,
        professionName: profMeta.name,
        categoryName: entry.stub.categoryName,
        name: entry.data.name,
        craftedItemId: entry.data.crafted_item.id,
        craftedQtyMin: minQty,
        craftedQtyMax: maxQty,
        reagents: (entry.data.reagents ?? [])
          .filter((r) => Boolean(r.reagent?.id))
          .map((r) => ({ itemId: r.reagent.id, quantity: r.quantity })),
      });
    }
  } catch {
    // Some skills (e.g. Poisons or gathering housing crafts) are absent from Blizzard's
    // static profession endpoint; fall through to Wago DB2 SkillLineAbility below.
  }

  // Fallback to Wago DB2 SkillLineAbility when Blizzard API has no recipes for this profession.
  if (normalized.length === 0) {
    const db2Recipes = await fetchDb2ProfessionRecipes(professionId);
    for (const rec of db2Recipes) {
      normalized.push({
        id: rec.recipeId,
        professionId,
        professionName: profMeta.name,
        categoryName: profMeta.name,
        name: rec.name,
        craftedItemId: rec.craftedItemId,
        craftedQtyMin: rec.craftedQty,
        craftedQtyMax: rec.craftedQty,
        reagents: rec.reagents,
      });
    }
  }

  return upsertNormalizedCatalog(
    cronSecret,
    normalized,
    { professionId, professionName: profMeta.name },
    startedAt,
  );
}

function classifyItemUseCategory(craftedItemName: string, cooldownHours: number | null): string {
  if (/essence/i.test(craftedItemName)) return "Essence Conversions";
  if (/\bdeck$/i.test(craftedItemName)) return "Darkmoon Decks";
  if (cooldownHours !== null) return "Cooldown Tools";
  return "Item Conversions";
}

export async function syncItemUseConversions(): Promise<SyncProfessionResult> {
  const startedAt = Date.now();
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) throw new Error("Missing CRON_SECRET");

  const conversions = await fetchDb2ItemUseConversions();
  const profById = new Map<number, string>(CRAFTING_PROFESSIONS.map((p) => [p.id, p.name]));

  const normalized: NormalizedRecipeInput[] = conversions.map((conv) => {
    const matchedProf = conv.requiredSkill > 0 ? profById.get(conv.requiredSkill) : undefined;
    const professionId = matchedProf ? conv.requiredSkill : 0;
    const professionName = matchedProf ?? "Item Use";
    const categoryName = classifyItemUseCategory(conv.craftedItemName, conv.cooldownHours);
    return {
      id: conv.recipeId,
      professionId,
      professionName,
      categoryName,
      name: conv.craftedItemName,
      craftedItemId: conv.craftedItemId,
      craftedQtyMin: conv.craftedQty,
      craftedQtyMax: conv.craftedQty,
      reagents: conv.reagents,
    };
  });

  const result = await upsertNormalizedCatalog(
    cronSecret,
    normalized,
    { professionId: 0, professionName: "Item Use" },
    startedAt,
  );

  // Immediately write exact skill requirements (e.g. Salt Shaker -> LW 250) for newly synced item-use rows.
  const skillRows = conversions
    .filter((c) => c.requiredSkillRank > 0)
    .map((c) => ({
      id: c.recipeId,
      required_skill: Math.min(300, c.requiredSkillRank),
      yellow_skill: null,
      grey_skill: null,
      skill_exact: true,
    }));

  if (skillRows.length > 0) {
    const supabase = getSupabaseClient();
    const { error: skillErr } = await supabase.rpc("update_recipe_skills", {
      p_secret: cronSecret,
      p_rows: skillRows,
    });
    if (skillErr) {
      throw new Error(`update_recipe_skills failed for item-use conversions: ${skillErr.message}`);
    }
  }

  return result;
}
