import "server-only";

export const WAGO_HEADERS = {
  "User-Agent": "forever-ledger/1.0 (WoW Forever crafting tracker)",
};

// Deterministic offset for synthetic DB2 item-use recipes so IDs never collide
// with Blizzard SkillLineAbility IDs (max ~60k) while staying inside 32-bit int.
export const ITEM_USE_RECIPE_ID_OFFSET = 10_000_000;

const MIN_COOLDOWN_MS = 3_600_000; // 1 hour
const COOLDOWN_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export async function fetchWagoDb2Csv(table: string, timeoutMs = 25_000): Promise<string> {
  const res = await fetch(`https://wago.tools/db2/${table}/csv?product=wowf`, {
    headers: WAGO_HEADERS,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Wago DB2 ${table} HTTP ${res.status}`);
  }
  return res.text();
}

export function parseCsvTable(text: string): { header: string[]; lines: string[] } {
  const lines = text.trim().split(/\r?\n/);
  const header = lines.length > 0 ? parseCsvLine(lines[0]) : [];
  return { header, lines };
}

function msToCooldownHours(ms: number): number {
  return Math.round((ms / 3_600_000) * 10) / 10;
}

export interface Db2ItemUseConversion {
  recipeId: number;
  spellId: number;
  spellName: string;
  parentItemId: number;
  parentItemName: string;
  requiredSkill: number;
  requiredSkillRank: number;
  craftedItemId: number;
  craftedItemName: string;
  craftedQty: number;
  cooldownHours: number | null;
  reagents: Array<{ itemId: number; quantity: number }>;
}

export interface Db2ProfessionRecipe {
  recipeId: number;
  spellId: number;
  name: string;
  craftedItemId: number;
  craftedQty: number;
  reagents: Array<{ itemId: number; quantity: number }>;
}

function parseSpellCooldownsMs(csvText: string): Map<number, number> {
  const { header, lines } = parseCsvTable(csvText);
  const iSpell = header.indexOf("SpellID");
  const iCat = header.indexOf("CategoryRecoveryTime");
  const iRec = header.indexOf("RecoveryTime");
  const map = new Map<number, number>();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const sid = Number(cols[iSpell]);
    if (!Number.isFinite(sid) || sid <= 0) continue;
    const ms = Math.max(Number(cols[iCat]) || 0, Number(cols[iRec]) || 0);
    if (ms > (map.get(sid) ?? 0)) map.set(sid, ms);
  }
  return map;
}

function parseSpellCreateItemEffects(csvText: string): Map<number, { itemId: number; qty: number }> {
  const { header, lines } = parseCsvTable(csvText);
  const iEffect = header.indexOf("Effect");
  const iSpell = header.indexOf("SpellID");
  const iItem = header.indexOf("EffectItemType");
  const iBase = header.indexOf("EffectBasePointsF");
  const map = new Map<number, { itemId: number; qty: number }>();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (Number(cols[iEffect]) !== 24) continue; // SPELL_EFFECT_CREATE_ITEM
    const sid = Number(cols[iSpell]);
    const itemId = Number(cols[iItem]);
    if (!sid || !itemId || map.has(sid)) continue;
    // Modern DB2 EffectBasePointsF is already exact count (0 => 1, 3 => 3).
    const qty = Math.max(1, Math.round(Number(cols[iBase]) || 0));
    map.set(sid, { itemId, qty });
  }
  return map;
}

function parseSpellReagents(csvText: string): Map<number, Array<{ itemId: number; quantity: number }>> {
  const { header, lines } = parseCsvTable(csvText);
  const iSpell = header.indexOf("SpellID");
  const iReag = Array.from({ length: 8 }, (_, idx) => header.indexOf(`Reagent_${idx}`));
  const iCnt = Array.from({ length: 8 }, (_, idx) => header.indexOf(`ReagentCount_${idx}`));
  const map = new Map<number, Array<{ itemId: number; quantity: number }>>();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const sid = Number(cols[iSpell]);
    if (!sid) continue;
    const list: Array<{ itemId: number; quantity: number }> = [];
    for (let k = 0; k < 8; k++) {
      const rid = Number(cols[iReag[k]]);
      const cnt = Number(cols[iCnt[k]]);
      if (rid > 0 && cnt > 0) list.push({ itemId: rid, quantity: cnt });
    }
    if (list.length > 0) map.set(sid, list);
  }
  return map;
}

function parseSpellNames(csvText: string): Map<number, string> {
  const { header, lines } = parseCsvTable(csvText);
  const iId = header.indexOf("ID");
  const iName = header.indexOf("Name_lang");
  const map = new Map<number, string>();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const id = Number(cols[iId]);
    if (id > 0) map.set(id, cols[iName] ?? "");
  }
  return map;
}

interface ParsedSparseItem {
  id: number;
  name: string;
  bonding: number;
  reqSkill: number;
  reqSkillRank: number;
}

function parseItemSparse(csvText: string): Map<number, ParsedSparseItem> {
  const { header, lines } = parseCsvTable(csvText);
  const iId = header.indexOf("ID");
  const iName = header.indexOf("Display_lang");
  const iBonding = header.indexOf("Bonding");
  const iReqSkill = header.indexOf("RequiredSkill");
  const iReqRank = header.indexOf("RequiredSkillRank");
  const map = new Map<number, ParsedSparseItem>();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const id = Number(cols[iId]);
    if (!id) continue;
    map.set(id, {
      id,
      name: cols[iName] ?? "",
      bonding: Number(cols[iBonding]) || 0,
      reqSkill: Number(cols[iReqSkill]) || 0,
      reqSkillRank: Number(cols[iReqRank]) || 0,
    });
  }
  return map;
}

interface ParsedItemEffect {
  id: number;
  triggerType: number;
  charges: number;
  cdMs: number;
  spellId: number;
}

function parseUseItemEffects(
  itemEffectCsv: string,
  itemXItemEffectCsv: string,
): Array<{ itemId: number; effect: ParsedItemEffect }> {
  const ieTable = parseCsvTable(itemEffectCsv);
  const iId = ieTable.header.indexOf("ID");
  const iTrig = ieTable.header.indexOf("TriggerType");
  const iChg = ieTable.header.indexOf("Charges");
  const iCd = ieTable.header.indexOf("CoolDownMSec");
  const iCatCd = ieTable.header.indexOf("CategoryCoolDownMSec");
  const iSpell = ieTable.header.indexOf("SpellID");

  const ieById = new Map<number, ParsedItemEffect>();
  for (let i = 1; i < ieTable.lines.length; i++) {
    const cols = parseCsvLine(ieTable.lines[i]);
    const triggerType = Number(cols[iTrig]) || 0;
    if (triggerType !== 0) continue; // Only On-Use (TriggerType == 0), skip OnLearn (6)
    const id = Number(cols[iId]);
    const spellId = Number(cols[iSpell]);
    if (!id || !spellId) continue;
    ieById.set(id, {
      id,
      triggerType,
      charges: Number(cols[iChg]) || 0,
      cdMs: Math.max(Number(cols[iCd]) || 0, Number(cols[iCatCd]) || 0),
      spellId,
    });
  }

  const ixTable = parseCsvTable(itemXItemEffectCsv);
  const ixItem = ixTable.header.indexOf("ItemID");
  const ixEff = ixTable.header.indexOf("ItemEffectID");
  const out: Array<{ itemId: number; effect: ParsedItemEffect }> = [];
  for (let i = 1; i < ixTable.lines.length; i++) {
    const cols = parseCsvLine(ixTable.lines[i]);
    const itemId = Number(cols[ixItem]);
    const eff = ieById.get(Number(cols[ixEff]));
    if (itemId > 0 && eff) out.push({ itemId, effect: eff });
  }
  return out;
}

export async function fetchDb2ItemUseConversions(): Promise<Db2ItemUseConversion[]> {
  const [ieCsv, ixieCsv, seCsv, srCsv, scCsv, snCsv, isCsv] = await Promise.all([
    fetchWagoDb2Csv("ItemEffect"),
    fetchWagoDb2Csv("ItemXItemEffect"),
    fetchWagoDb2Csv("SpellEffect", 30_000),
    fetchWagoDb2Csv("SpellReagents"),
    fetchWagoDb2Csv("SpellCooldowns"),
    fetchWagoDb2Csv("SpellName"),
    fetchWagoDb2Csv("ItemSparse", 30_000),
  ]);

  const useEffects = parseUseItemEffects(ieCsv, ixieCsv);
  const createItems = parseSpellCreateItemEffects(seCsv);
  const spellReagents = parseSpellReagents(srCsv);
  const spellCooldowns = parseSpellCooldownsMs(scCsv);
  const spellNames = parseSpellNames(snCsv);
  const items = parseItemSparse(isCsv);

  const seenSpells = new Set<number>();
  const results: Db2ItemUseConversion[] = [];

  for (const { itemId: parentItemId, effect } of useEffects) {
    const spellId = effect.spellId;
    if (seenSpells.has(spellId)) continue;

    const created = createItems.get(spellId);
    if (!created) continue;

    const parentItem = items.get(parentItemId);
    const outItem = items.get(created.itemId);
    if (!parentItem || !outItem) continue;

    // Skip BoP (1) / Quest (4) outputs and test/deprecated entries
    if (outItem.bonding === 1 || outItem.bonding === 4) continue;
    if (/\(DND\)|DEPRECATED/i.test(outItem.name) || /\(DND\)|DEPRECATED/i.test(parentItem.name)) {
      continue;
    }

    // Build consumed reagents: SpellReagents + parent item itself if Charges < 0 (consumed on use)
    const byReagent = new Map<number, number>();
    for (const r of spellReagents.get(spellId) ?? []) {
      byReagent.set(r.itemId, (byReagent.get(r.itemId) ?? 0) + r.quantity);
    }
    if (effect.charges < 0) {
      if (parentItem.bonding === 1 || parentItem.bonding === 4) continue;
      byReagent.set(parentItemId, (byReagent.get(parentItemId) ?? 0) + 1);
    }
    if (byReagent.size === 0) continue; // Skip conjure-only tomes

    const reagents = [...byReagent.entries()].map(([itemId, quantity]) => ({ itemId, quantity }));

    // Skip toy self-loops (e.g., Happy Fun Rock -> Happy Fun Rock)
    if (reagents.length === 1 && reagents[0].itemId === created.itemId) continue;

    const cdMs = Math.max(effect.cdMs, spellCooldowns.get(spellId) ?? 0);
    seenSpells.add(spellId);

    results.push({
      recipeId: ITEM_USE_RECIPE_ID_OFFSET + spellId,
      spellId,
      spellName: spellNames.get(spellId) || outItem.name,
      parentItemId,
      parentItemName: parentItem.name,
      requiredSkill: parentItem.reqSkill,
      requiredSkillRank: parentItem.reqSkillRank,
      craftedItemId: created.itemId,
      craftedItemName: outItem.name,
      craftedQty: created.qty,
      cooldownHours: cdMs >= MIN_COOLDOWN_MS ? msToCooldownHours(cdMs) : null,
      reagents,
    });
  }

  return results;
}

export async function fetchDb2ProfessionRecipes(
  professionId: number,
): Promise<Db2ProfessionRecipe[]> {
  const [slaCsv, seCsv, srCsv, snCsv, isCsv] = await Promise.all([
    fetchWagoDb2Csv("SkillLineAbility"),
    fetchWagoDb2Csv("SpellEffect", 30_000),
    fetchWagoDb2Csv("SpellReagents"),
    fetchWagoDb2Csv("SpellName"),
    fetchWagoDb2Csv("ItemSparse", 30_000),
  ]);

  const createItems = parseSpellCreateItemEffects(seCsv);
  const spellReagents = parseSpellReagents(srCsv);
  const spellNames = parseSpellNames(snCsv);
  const items = parseItemSparse(isCsv);

  const { header, lines } = parseCsvTable(slaCsv);
  const iId = header.indexOf("ID");
  const iSkill = header.indexOf("SkillLine");
  const iSpell = header.indexOf("Spell");

  const results: Db2ProfessionRecipe[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (Number(cols[iSkill]) !== professionId) continue;
    const recipeId = Number(cols[iId]);
    const spellId = Number(cols[iSpell]);
    if (!recipeId || !spellId) continue;

    const created = createItems.get(spellId);
    const reagents = spellReagents.get(spellId);
    if (!created || !reagents || reagents.length === 0) continue;

    const outItem = items.get(created.itemId);
    if (!outItem || outItem.bonding === 1 || outItem.bonding === 4) continue;
    if (/\(DND\)|DEPRECATED/i.test(outItem.name)) continue;

    results.push({
      recipeId,
      spellId,
      name: spellNames.get(spellId) || outItem.name,
      craftedItemId: created.itemId,
      craftedQty: created.qty,
      reagents,
    });
  }

  return results;
}

// 24h in-memory cache of DB2 recipe cooldowns (>= 1h) keyed by recipe.id
// (SkillLineAbility.ID for profession recipes, ITEM_USE_RECIPE_ID_OFFSET + spellId for item-use).
let cooldownCache: { expiresAt: number; map: Map<number, number> } | null = null;
let cooldownInFlight: Promise<Map<number, number>> | null = null;

export async function fetchDb2CooldownHoursByRecipeId(): Promise<Map<number, number>> {
  if (cooldownCache && Date.now() < cooldownCache.expiresAt) {
    return cooldownCache.map;
  }
  if (cooldownInFlight) return cooldownInFlight;

  cooldownInFlight = (async () => {
    try {
      const [slaCsv, scCsv, ieCsv, ixieCsv] = await Promise.all([
        fetchWagoDb2Csv("SkillLineAbility", 15_000),
        fetchWagoDb2Csv("SpellCooldowns", 15_000),
        fetchWagoDb2Csv("ItemEffect", 15_000),
        fetchWagoDb2Csv("ItemXItemEffect", 15_000),
      ]);

      const spellCooldowns = parseSpellCooldownsMs(scCsv);
      const map = new Map<number, number>();

      // Profession recipes: SkillLineAbility.ID -> cooldown hours
      const slaTable = parseCsvTable(slaCsv);
      const iId = slaTable.header.indexOf("ID");
      const iSpell = slaTable.header.indexOf("Spell");
      for (let i = 1; i < slaTable.lines.length; i++) {
        const cols = parseCsvLine(slaTable.lines[i]);
        const slaId = Number(cols[iId]);
        const spellId = Number(cols[iSpell]);
        const cdMs = spellCooldowns.get(spellId) ?? 0;
        if (slaId > 0 && cdMs >= MIN_COOLDOWN_MS) {
          map.set(slaId, msToCooldownHours(cdMs));
        }
      }

      // Item-use recipes: ITEM_USE_RECIPE_ID_OFFSET + SpellID -> cooldown hours
      for (const { effect } of parseUseItemEffects(ieCsv, ixieCsv)) {
        const cdMs = Math.max(effect.cdMs, spellCooldowns.get(effect.spellId) ?? 0);
        if (cdMs >= MIN_COOLDOWN_MS) {
          const syntheticId = ITEM_USE_RECIPE_ID_OFFSET + effect.spellId;
          const hours = msToCooldownHours(cdMs);
          if (hours > (map.get(syntheticId) ?? 0)) {
            map.set(syntheticId, hours);
          }
        }
      }

      cooldownCache = { expiresAt: Date.now() + COOLDOWN_CACHE_TTL_MS, map };
      return map;
    } catch {
      // Never fail dashboard rendering if Wago DB2 is temporarily unavailable
      return cooldownCache?.map ?? new Map<number, number>();
    } finally {
      cooldownInFlight = null;
    }
  })();

  return cooldownInFlight;
}

export async function fetchDb2ItemUseSkillRanks(): Promise<Map<number, number>> {
  const [ieCsv, ixieCsv, isCsv] = await Promise.all([
    fetchWagoDb2Csv("ItemEffect"),
    fetchWagoDb2Csv("ItemXItemEffect"),
    fetchWagoDb2Csv("ItemSparse", 30_000),
  ]);
  const items = parseItemSparse(isCsv);
  const ranks = new Map<number, number>();
  for (const { itemId, effect } of parseUseItemEffects(ieCsv, ixieCsv)) {
    const it = items.get(itemId);
    if (it && it.reqSkillRank > 0) {
      const syntheticId = ITEM_USE_RECIPE_ID_OFFSET + effect.spellId;
      ranks.set(syntheticId, Math.min(300, it.reqSkillRank));
    }
  }
  return ranks;
}
