import "server-only";

import {
  fetchDb2ItemUseSkillRanks,
  fetchWagoDb2Csv,
  ITEM_USE_RECIPE_ID_OFFSET,
  parseCsvLine,
  parseCsvTable,
} from "@/lib/blizzard/wagoDb2";
import { getSupabaseClient } from "@/lib/supabase";

function normalizeRecipeTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^(recipe|schematic|pattern|plans|formula|manual):\s*/i, "")
    .replace(/[^a-z0-9]+/g, "");
}

export interface SyncSkillsResult {
  totalRecipes: number;
  updated: number;
  exactFromScrolls: number;
  derivedFromTrainer: number;
  durationMs: number;
}

export async function syncRecipeSkillLevels(): Promise<SyncSkillsResult> {
  const startedAt = Date.now();
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) throw new Error("Missing CRON_SECRET");

  const supabase = getSupabaseClient();

  const [slaTxt, itemSparseTxt, itemUseSkillRanks] = await Promise.all([
    fetchWagoDb2Csv("SkillLineAbility", 25_000),
    fetchWagoDb2Csv("ItemSparse", 30_000),
    fetchDb2ItemUseSkillRanks(),
  ]);

  // Parse ItemSparse for exact recipe scroll RequiredSkillRank
  const { header: isHeader, lines: isLines } = parseCsvTable(itemSparseTxt);
  const iReqSkill = isHeader.indexOf("RequiredSkill");
  const iReqRank = isHeader.indexOf("RequiredSkillRank");
  const iDisplay = isHeader.indexOf("Display_lang");

  const scrollRankByKey = new Map<string, number>();
  for (let i = 1; i < isLines.length; i++) {
    const cols = parseCsvLine(isLines[i]);
    const name = cols[iDisplay] ?? "";
    const reqRank = Number(cols[iReqRank]);
    const reqSkill = Number(cols[iReqSkill]);
    if (
      reqRank > 0 &&
      reqSkill > 0 &&
      /^(Recipe|Schematic|Pattern|Plans|Formula|Manual):/i.test(name)
    ) {
      scrollRankByKey.set(`${reqSkill}:${normalizeRecipeTitle(name)}`, Math.min(300, reqRank));
    }
  }

  // Parse SkillLineAbility for yellow/grey thresholds and starter AcquireMethod
  const { header: slaHeader, lines: slaLines } = parseCsvTable(slaTxt);
  const iId = slaHeader.indexOf("ID");
  const iYellow = slaHeader.indexOf("TrivialSkillLineRankLow");
  const iGrey = slaHeader.indexOf("TrivialSkillLineRankHigh");
  const iAcq = slaHeader.indexOf("AcquireMethod");

  const slaById = new Map<number, { yellow: number; grey: number; acq: number }>();
  for (let i = 1; i < slaLines.length; i++) {
    const cols = parseCsvLine(slaLines[i]);
    const id = Number(cols[iId]);
    if (!Number.isFinite(id) || id <= 0) continue;
    slaById.set(id, {
      yellow: Number(cols[iYellow]) || 0,
      grey: Number(cols[iGrey]) || 0,
      acq: Number(cols[iAcq]) || 0,
    });
  }

  // Load all recipes from Supabase (paginated)
  const recipes: Array<{ id: number; name: string; profession_id: number }> = [];
  const PAGE = 1000;
  let offset = 0;
  for (;;) {
    const { data, error } = await supabase
      .from("recipes")
      .select("id, name, profession_id")
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(`Failed to read recipes: ${error.message}`);
    const batch = data ?? [];
    recipes.push(...batch);
    if (batch.length < PAGE) break;
    offset += PAGE;
  }

  let exactFromScrolls = 0;
  let derivedFromTrainer = 0;

  const updates = recipes.map((rec) => {
    // Synthetic DB2 item-use conversions (e.g. Salt Shaker -> LW 250)
    if (rec.id >= ITEM_USE_RECIPE_ID_OFFSET) {
      const itemRank = itemUseSkillRanks.get(rec.id);
      if (itemRank && itemRank > 0) {
        exactFromScrolls += 1;
        return {
          id: rec.id,
          required_skill: itemRank,
          yellow_skill: null,
          grey_skill: null,
          skill_exact: true,
        };
      }
      return {
        id: rec.id,
        required_skill: 1,
        yellow_skill: null,
        grey_skill: null,
        skill_exact: true,
      };
    }

    const exactRank = scrollRankByKey.get(`${rec.profession_id}:${normalizeRecipeTitle(rec.name)}`);
    const sla = slaById.get(rec.id);
    const yellow = sla?.yellow ?? 0;
    const grey = sla?.grey ?? 0;

    let requiredSkill = 1;
    let skillExact = false;

    if (exactRank && exactRank > 0) {
      requiredSkill = Math.min(300, exactRank);
      skillExact = true;
      exactFromScrolls += 1;
    } else if (sla) {
      derivedFromTrainer += 1;
      if (sla.acq === 1 || yellow <= 55) {
        requiredSkill = 1;
      } else {
        const raw = Math.max(1, Math.min(300, yellow - 20));
        requiredSkill = Math.max(1, Math.min(300, Math.round(raw / 5) * 5));
      }
    }

    return {
      id: rec.id,
      required_skill: requiredSkill,
      yellow_skill: yellow > 0 ? yellow : null,
      grey_skill: grey > 0 ? grey : null,
      skill_exact: skillExact,
    };
  });

  const { data: updatedCount, error: rpcError } = await supabase.rpc("update_recipe_skills", {
    p_secret: cronSecret,
    p_rows: updates,
  });

  if (rpcError) {
    throw new Error(`update_recipe_skills failed: ${rpcError.message}`);
  }

  return {
    totalRecipes: recipes.length,
    updated: Number(updatedCount ?? 0),
    exactFromScrolls,
    derivedFromTrainer,
    durationMs: Date.now() - startedAt,
  };
}
