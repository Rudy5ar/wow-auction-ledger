"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  EyeOff,
  Filter,
  Hammer,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";

import { CoinValue } from "@/components/CoinValue";
import { PriceTrendChart } from "@/components/PriceTrendChart";
import { formatRelativeTime, qualityColorClass, wowheadClassicUrl } from "@/lib/format";
import type { CraftProfitRow, DashboardPayload } from "@/lib/profit/engine";
import type { ItemDetailPayload } from "@/lib/profit/itemHistory";

type SortKey = "profit" | "roi" | "supply" | "cost" | "skill";

const CONSUMABLE_PROFS = new Set(["Alchemy", "Cooking", "Enchanting", "Engineering", "First Aid", "Poisons"]);
const SKILLS_STORAGE_KEY = "forever_ledger_skills_v1";
const EXCLUDED_CATS_STORAGE_KEY = "forever_ledger_excluded_cats_v1";
const HIDE_COOLDOWNS_STORAGE_KEY = "forever_ledger_hide_cd_v1";

function categoryKey(professionName: string, categoryName: string | null): string {
  return `${professionName}::${categoryName ?? "Uncategorized"}`;
}

function formatCooldownLabel(hours: number | null): string {
  if (!hours) return "CD";
  if (hours >= 24) return `${Math.round(hours / 24)}d CD`;
  return `${Math.round(hours)}h CD`;
}

const ARMOR_OR_WEAPON_PATTERN =
  /chestguard|gauntlet|legguard|boot|helmet|belt|pauldron|bracer|cloak|robe|vest|glove|shoe|legging|hood|spaulder|shirt|sword|axe|mace|dagger|polearm|fist weapon|thrown|shield|headgear|ranged weapon|wand|stave|off-hand/i;
const SKILL_PROFESSION_ORDER = [
  "Alchemy",
  "Cooking",
  "Enchanting",
  "Engineering",
  "First Aid",
  "Mining",
  "Blacksmithing",
  "Leatherworking",
  "Tailoring",
  "Fishing",
  "Herbalism",
  "Skinning",
  "Poisons",
];
const ALL_PROFESSION_ORDER = [...SKILL_PROFESSION_ORDER, "Item Use"];

type SkillDifficulty = "orange" | "yellow" | "green" | "grey" | "unknown";

function getSkillDifficulty(
  recipe: CraftProfitRow,
  userSkill: number | undefined,
): SkillDifficulty {
  if (userSkill === undefined) return "unknown";
  const yellow = recipe.yellowSkill;
  const grey = recipe.greySkill;
  if (!yellow || !grey) return "unknown";
  if (userSkill < yellow) return "orange";
  const green = Math.floor((yellow + grey) / 2);
  if (userSkill < green) return "yellow";
  if (userSkill < grey) return "green";
  return "grey";
}

function SkillBadge({
  recipe,
  userSkill,
}: {
  recipe: CraftProfitRow;
  userSkill: number | undefined;
}) {
  const diff = getSkillDifficulty(recipe, userSkill);

  const badgeStyles: Record<SkillDifficulty, string> = {
    orange: "border-[#FF8040]/45 bg-[#FF8040]/15 text-[#FF9457]",
    yellow: "border-gold/45 bg-gold/15 text-gold",
    green: "border-profit/45 bg-profit/12 text-profit",
    grey: "border-line bg-ground/80 text-ink-faint",
    unknown: "border-line bg-ground/60 text-ink-dim",
  };

  const dotStyles: Record<SkillDifficulty, string> = {
    orange: "bg-[#FF8040]",
    yellow: "bg-gold",
    green: "bg-profit",
    grey: "bg-ink-faint",
    unknown: "bg-ink-faint/60",
  };

  const title =
    diff === "orange"
      ? `Req ${recipe.requiredSkill} — Guaranteed skill-up (Orange)`
      : diff === "yellow"
        ? `Req ${recipe.requiredSkill} — Likely skill-up (Yellow)`
        : diff === "green"
          ? `Req ${recipe.requiredSkill} — Chance to skill-up (Green)`
          : diff === "grey"
            ? `Req ${recipe.requiredSkill} — No skill-up (Grey, pure gold flip)`
            : `Requires ${recipe.professionName} ${recipe.requiredSkill}`;

  return (
    <span
      title={title}
      className={`font-mono-num inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badgeStyles[diff]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyles[diff]}`} aria-hidden />
      {recipe.requiredSkill}
    </span>
  );
}

function LiquidityBadge({ level, auctions }: { level: CraftProfitRow["liquidity"]; auctions: number }) {
  const styles =
    level === "high"
      ? "border-profit/30 bg-profit/10 text-profit"
      : level === "medium"
        ? "border-gold/30 bg-gold/10 text-gold"
        : "border-line bg-panel text-ink-faint";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles}`}
      title={`${auctions} active AH listings`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          level === "high" ? "bg-profit" : level === "medium" ? "bg-gold" : "bg-ink-faint"
        }`}
      />
      {auctions}
    </span>
  );
}

export function CraftingWorkbench({ data }: { data: DashboardPayload }) {
  const [profession, setProfession] = useState<string>("consumables");
  const [search, setSearch] = useState("");
  const [profitableOnly, setProfitableOnly] = useState(true);
  const [hideSpikes, setHideSpikes] = useState(true);
  const [minLiquidity, setMinLiquidity] = useState(true);
  const [hideCooldowns, setHideCooldowns] = useState(false);
  const [excludedCats, setExcludedCats] = useState<ReadonlySet<string>>(() => new Set());
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [showAllCatsForProf, setShowAllCatsForProf] = useState(false);
  const [skillUpsOnly, setSkillUpsOnly] = useState(false);
  const [eligibleOnly, setEligibleOnly] = useState(true);
  const [mySkills, setMySkills] = useState<Record<string, number>>({});
  const [skillsDrawerOpen, setSkillsDrawerOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("profit");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [historyCache, setHistoryCache] = useState<Record<number, ItemDetailPayload | "loading" | "error">>({});
  const [cart, setCart] = useState<Record<number, number>>({});
  const [copiedMode, setCopiedMode] = useState<"auctionator" | "tsm" | null>(null);

  // Restore saved character profession levels & category exclusions from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SKILLS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const clean: Record<string, number> = {};
        for (const [k, v] of Object.entries(parsed)) {
          const num = Number(v);
          if (SKILL_PROFESSION_ORDER.includes(k) && Number.isFinite(num) && num >= 1 && num <= 300) {
            clean[k] = Math.round(num);
          }
        }
        setMySkills(clean);
      }
      const rawCats = window.localStorage.getItem(EXCLUDED_CATS_STORAGE_KEY);
      if (rawCats) {
        const parsedCats = JSON.parse(rawCats) as unknown;
        if (Array.isArray(parsedCats)) {
          setExcludedCats(new Set(parsedCats.filter((x): x is string => typeof x === "string")));
        }
      }
      const rawCd = window.localStorage.getItem(HIDE_COOLDOWNS_STORAGE_KEY);
      if (rawCd === "1") {
        setHideCooldowns(true);
      }
    } catch {
      // Ignore corrupt storage
    }
  }, []);

  function saveExcludedCats(next: ReadonlySet<string>) {
    setExcludedCats(next);
    try {
      window.localStorage.setItem(EXCLUDED_CATS_STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      // Ignore storage errors
    }
  }

  function toggleCategoryExcluded(key: string) {
    const next = new Set(excludedCats);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    saveExcludedCats(next);
  }

  function excludeCategoryBatch(keys: string[], exclude: boolean) {
    const next = new Set(excludedCats);
    for (const k of keys) {
      if (exclude) next.add(k);
      else next.delete(k);
    }
    saveExcludedCats(next);
  }

  function toggleHideCooldowns() {
    setHideCooldowns((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(HIDE_COOLDOWNS_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore
      }
      return next;
    });
  }

  function updateProfessionSkill(profName: string, rawValue: string) {
    setMySkills((prev) => {
      const next = { ...prev };
      const trimmed = rawValue.trim();
      if (trimmed === "") {
        delete next[profName];
      } else {
        const parsed = Number.parseInt(trimmed, 10);
        if (Number.isFinite(parsed)) {
          next[profName] = Math.max(1, Math.min(300, parsed));
        }
      }
      try {
        window.localStorage.setItem(SKILLS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    if (rawValue.trim() !== "") {
      setEligibleOnly(true);
    }
  }

  function clearAllSkills() {
    setMySkills({});
    setSkillUpsOnly(false);
    try {
      window.localStorage.removeItem(SKILLS_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  const configuredSkills = useMemo(() => Object.entries(mySkills), [mySkills]);
  const hasAnySkillConfigured = configuredSkills.length > 0;
  const isSingleProfession = profession !== "all" && profession !== "consumables";
  const activeProfSkill = isSingleProfession ? mySkills[profession] : undefined;

  const professions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of data.recipes) {
      counts.set(r.professionName, (counts.get(r.professionName) ?? 0) + 1);
    }
    return ALL_PROFESSION_ORDER.filter((name) => counts.has(name)).map(
      (name) => [name, counts.get(name) ?? 0] as const,
    );
  }, [data.recipes]);

  // Categories available in the currently selected profession(s)
  const activeCategories = useMemo(() => {
    const map = new Map<
      string,
      { key: string; professionName: string; categoryName: string; count: number; isCooldownCat: boolean }
    >();
    for (const r of data.recipes) {
      if (profession === "consumables" && !CONSUMABLE_PROFS.has(r.professionName)) continue;
      if (isSingleProfession && r.professionName !== profession) continue;
      const cat = r.categoryName ?? "Uncategorized";
      const key = categoryKey(r.professionName, cat);
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
        if (r.isCooldown) prev.isCooldownCat = true;
      } else {
        map.set(key, {
          key,
          professionName: r.professionName,
          categoryName: cat,
          count: 1,
          isCooldownCat: r.isCooldown,
        });
      }
    }
    return [...map.values()].sort(
      (a, b) =>
        Number(b.isCooldownCat) - Number(a.isCooldownCat) ||
        b.count - a.count ||
        a.categoryName.localeCompare(b.categoryName),
    );
  }, [data.recipes, profession, isSingleProfession]);

  const hiddenInActiveCount = useMemo(
    () => activeCategories.filter((c) => excludedCats.has(c.key)).length,
    [activeCategories, excludedCats],
  );

  const gearCategoryKeys = useMemo(
    () =>
      activeCategories
        .filter((c) => ARMOR_OR_WEAPON_PATTERN.test(c.categoryName))
        .map((c) => c.key),
    [activeCategories],
  );

  const allGearExcluded =
    gearCategoryKeys.length > 0 && gearCategoryKeys.every((k) => excludedCats.has(k));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data.recipes.filter((r) => {
      if (profession === "consumables" && !CONSUMABLE_PROFS.has(r.professionName)) return false;
      if (profession !== "all" && profession !== "consumables" && r.professionName !== profession) {
        return false;
      }

      if (hideCooldowns && r.isCooldown) return false;
      if (excludedCats.has(categoryKey(r.professionName, r.categoryName))) return false;

      // Profession level eligibility filtering (Item Use conversions require no profession)
      if (eligibleOnly && hasAnySkillConfigured && r.professionId !== 0) {
        const userSkill = mySkills[r.professionName];
        if (isSingleProfession) {
          if (userSkill !== undefined && r.requiredSkill > userSkill) return false;
        } else {
          // On "All Professions" or "Consumables", restrict to professions the user configured & eligible skill!
          if (userSkill === undefined || r.requiredSkill > userSkill) return false;
        }
      }

      // Optional skill-ups only filter (exclude grey crafts)
      if (skillUpsOnly) {
        const userSkill = mySkills[r.professionName];
        if (userSkill === undefined) return false;
        const diff = getSkillDifficulty(r, userSkill);
        if (diff === "grey" || diff === "unknown") return false;
      }

      if (profitableOnly && (r.netProfit === null || r.netProfit <= 0)) return false;
      if (hideSpikes && r.spikeWarning) return false;
      if (minLiquidity && r.liquidity === "low") return false;
      if (q) {
        const hay = `${r.recipeName} ${r.craftedItemName} ${r.professionName} ${r.categoryName ?? ""} ${r.reagents.map((x) => x.itemName).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "roi") return (b.roiPct ?? -9999) - (a.roiPct ?? -9999);
      if (sortBy === "supply") return b.outputAuctions - a.outputAuctions;
      if (sortBy === "cost") {
        return (a.smartReagentCost ?? Number.MAX_SAFE_INTEGER) - (b.smartReagentCost ?? Number.MAX_SAFE_INTEGER);
      }
      if (sortBy === "skill") {
        if (b.requiredSkill !== a.requiredSkill) return b.requiredSkill - a.requiredSkill;
        return (b.netProfit ?? Number.NEGATIVE_INFINITY) - (a.netProfit ?? Number.NEGATIVE_INFINITY);
      }
      return (b.netProfit ?? Number.NEGATIVE_INFINITY) - (a.netProfit ?? Number.NEGATIVE_INFINITY);
    });
  }, [
    data.recipes,
    profession,
    search,
    profitableOnly,
    hideSpikes,
    minLiquidity,
    hideCooldowns,
    excludedCats,
    eligibleOnly,
    hasAnySkillConfigured,
    mySkills,
    isSingleProfession,
    skillUpsOnly,
    sortBy,
  ]);

  async function toggleExpand(recipe: CraftProfitRow) {
    if (expandedId === recipe.recipeId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(recipe.recipeId);
    const itemId = recipe.craftedItemId;
    if (historyCache[itemId]) return;
    setHistoryCache((prev) => ({ ...prev, [itemId]: "loading" }));
    try {
      const res = await fetch(`/api/items/${itemId}/history?days=30`);
      if (!res.ok) throw new Error("Failed");
      const json = (await res.json()) as ItemDetailPayload;
      setHistoryCache((prev) => ({ ...prev, [itemId]: json }));
    } catch {
      setHistoryCache((prev) => ({ ...prev, [itemId]: "error" }));
    }
  }

  function updateCart(recipeId: number, delta: number) {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[recipeId] ?? 0) + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[recipeId];
        return copy;
      }
      return { ...prev, [recipeId]: nextQty };
    });
  }

  const shoppingSummary = useMemo(() => {
    const entries = Object.entries(cart)
      .map(([idStr, qty]) => {
        const recipe = data.recipes.find((r) => r.recipeId === Number(idStr));
        return recipe ? { recipe, qty } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const ahMats = new Map<
      number,
      { itemId: number; name: string; iconUrl: string | null; qty: number; unitCost: number; source: string }
    >();
    const vendorMats = new Map<
      number,
      { itemId: number; name: string; iconUrl: string | null; qty: number; unitCost: number }
    >();

    let totalCost = 0;
    let totalGross = 0;
    let totalAhCut = 0;
    let totalProfit = 0;

    for (const { recipe, qty } of entries) {
      totalCost += (recipe.smartReagentCost ?? 0) * qty;
      totalGross += (recipe.grossRevenue ?? 0) * qty;
      totalAhCut += (recipe.ahCut ?? 0) * qty;
      totalProfit += (recipe.netProfit ?? 0) * qty;

      for (const r of recipe.reagents) {
        const need = r.quantity * qty;
        if (r.source === "vendor") {
          const prev = vendorMats.get(r.itemId);
          vendorMats.set(r.itemId, {
            itemId: r.itemId,
            name: r.itemName,
            iconUrl: r.iconUrl,
            qty: (prev?.qty ?? 0) + need,
            unitCost: r.unitCost ?? 0,
          });
        } else {
          const prev = ahMats.get(r.itemId);
          ahMats.set(r.itemId, {
            itemId: r.itemId,
            name: r.itemName,
            iconUrl: r.iconUrl,
            qty: (prev?.qty ?? 0) + need,
            unitCost: r.unitCost ?? 0,
            source: r.source,
          });
        }
      }
    }

    return {
      entries,
      ahMats: [...ahMats.values()].sort((a, b) => b.qty * b.unitCost - a.qty * a.unitCost),
      vendorMats: [...vendorMats.values()].sort((a, b) => b.qty * b.unitCost - a.qty * a.unitCost),
      totalCost,
      totalGross,
      totalAhCut,
      totalProfit,
    };
  }, [cart, data.recipes]);

  async function copyShoppingList(mode: "auctionator" | "tsm") {
    const mats = shoppingSummary.ahMats;
    if (mats.length === 0) return;
    const text =
      mode === "auctionator"
        ? mats.map((m) => `"${m.name}"`).join(";")
        : mats.map((m) => `i:${m.itemId}`).join(",");
    await navigator.clipboard.writeText(text);
    setCopiedMode(mode);
    setTimeout(() => setCopiedMode(null), 2000);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Craft for Profit
          </h1>
          <p className="mt-1 text-sm text-ink-dim">
            Buy reagents on <span className="font-medium text-ink">{data.market.rulesetName} · Alliance</span>,
            craft, and sell after the {(data.market.ahCutBps / 100).toFixed(0)}% AH cut. Set your profession
            skill below to see only eligible flips.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-raised px-3 py-2 text-xs">
          <span className="h-2 w-2 rounded-full bg-profit" />
          <span className="text-ink-faint">AH snapshot:</span>
          <span className="font-mono-num font-semibold text-ink">
            {formatRelativeTime(data.market.lastIngestedAt)}
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
            {hasAnySkillConfigured && eligibleOnly ? "Top Eligible Profit" : "Top Craft Profit"}
          </div>
          <div className="mt-1.5 text-xl font-bold">
            <CoinValue copper={filtered[0]?.netProfit ?? data.stats.topProfitCopper} signed />
          </div>
          <div className="mt-0.5 truncate text-xs text-ink-faint">
            {filtered[0]?.craftedItemName ?? "Best single craft margin"}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
            Matching Flips
          </div>
          <div className="font-mono-num mt-1.5 text-xl font-bold text-profit">
            {filtered.length.toLocaleString()}
            <span className="ml-1.5 text-xs font-normal text-ink-faint">
              / {data.stats.totalRecipes.toLocaleString()}
            </span>
          </div>
          <div className="mt-0.5 text-xs text-ink-faint">
            {hasAnySkillConfigured && eligibleOnly
              ? "Filtered to your profession levels"
              : "After 5% AH cut & vendor mats"}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
            Live AH Items
          </div>
          <div className="font-mono-num mt-1.5 text-xl font-bold text-ink">
            {data.stats.pricedItems.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-ink-faint">Commodities + gear indexed</div>
        </div>
        <div className="rounded-xl border border-line bg-raised p-4">
          <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
            Shopping Queue
          </div>
          <div className="mt-1.5 text-xl font-bold">
            {shoppingSummary.entries.length > 0 ? (
              <CoinValue copper={shoppingSummary.totalProfit} signed />
            ) : (
              <span className="font-mono-num text-ink-faint">0 crafts</span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-ink-faint">
            {shoppingSummary.entries.length > 0
              ? `${shoppingSummary.entries.length} recipes queued`
              : "Use + on any row to build list"}
          </div>
        </div>
      </div>

      {/* Filters & Profession Level Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-raised p-4">
        {/* Profession Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "consumables", label: "Consumables & Reagents" },
            { key: "all", label: "All Professions" },
            ...professions.map(([name, cnt]) => {
              const lvl = mySkills[name];
              return {
                key: name,
                label: lvl ? `${name} (${lvl})` : `${name} (${cnt})`,
                hasSkill: Boolean(lvl),
              };
            }),
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setProfession(tab.key);
                setShowAllCatsForProf(false);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                profession === tab.key
                  ? "border-gold/50 bg-gold/15 text-gold"
                  : "hasSkill" in tab && tab.hasSkill
                    ? "border-profit/35 bg-profit/10 text-profit hover:border-profit/60"
                    : "border-line bg-ground/60 text-ink-dim hover:border-line-strong hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* My Profession Level Controls */}
        <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-ground/70 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {isSingleProfession ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Hammer size={14} className="text-gold" />
                <label htmlFor="single-prof-skill" className="font-semibold text-ink">
                  Your {profession} skill:
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="single-prof-skill"
                    type="number"
                    min={1}
                    max={300}
                    placeholder="1–300"
                    value={activeProfSkill ?? ""}
                    onChange={(e) => updateProfessionSkill(profession, e.target.value)}
                    className="font-mono-num w-20 rounded-md border border-line-strong bg-raised px-2 py-1 text-xs font-semibold text-gold placeholder:font-normal placeholder:text-ink-faint focus:border-gold focus:outline-none"
                  />
                  <span className="text-ink-faint">/ 300</span>
                </div>
                <div className="flex items-center gap-1">
                  {[75, 150, 225, 300].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateProfessionSkill(profession, String(preset))}
                      className={`font-mono-num rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        activeProfSkill === preset
                          ? "border-gold/50 bg-gold/15 text-gold"
                          : "border-line bg-raised text-ink-faint hover:text-ink"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  {activeProfSkill !== undefined ? (
                    <button
                      type="button"
                      onClick={() => updateProfessionSkill(profession, "")}
                      className="rounded border border-line px-2 py-0.5 text-[11px] text-ink-faint hover:text-loss"
                    >
                      Reset
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Hammer size={14} className="text-gold" />
                <span className="font-semibold text-ink">My Profession Levels:</span>
                {configuredSkills.length === 0 ? (
                  <span className="text-ink-faint">Not set — showing all skill levels (1–300)</span>
                ) : (
                  configuredSkills.map(([name, lvl]) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1.5 rounded-md border border-profit/35 bg-profit/10 px-2 py-0.5 text-[11px] font-semibold text-profit"
                    >
                      {name} <span className="font-mono-num">{lvl}</span>
                      <button
                        type="button"
                        onClick={() => updateProfessionSkill(name, "")}
                        aria-label={`Clear ${name} level`}
                        className="text-profit/70 hover:text-loss"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {hasAnySkillConfigured ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEligibleOnly((v) => !v)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      eligibleOnly
                        ? "border-profit/45 bg-profit/12 text-profit"
                        : "border-line bg-raised text-ink-faint hover:text-ink"
                    }`}
                  >
                    Eligible only
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkillUpsOnly((v) => !v)}
                    title="Hide grey recipes — only show profitable crafts that still grant skill-ups"
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      skillUpsOnly
                        ? "border-[#FF8040]/50 bg-[#FF8040]/15 text-[#FF9457]"
                        : "border-line bg-raised text-ink-faint hover:text-ink"
                    }`}
                  >
                    Skill-ups only
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => setSkillsDrawerOpen((v) => !v)}
                className="rounded-md border border-gold/40 bg-gold/12 px-2.5 py-1 text-xs font-semibold text-gold transition-colors hover:bg-gold/20"
              >
                {skillsDrawerOpen ? "Done" : hasAnySkillConfigured ? "Edit all levels" : "Set my levels"}
              </button>
            </div>
          </div>

          {skillsDrawerOpen ? (
            <div className="border-t border-line/70 pt-2.5">
              <div className="mb-2 flex items-center justify-between text-[11px] text-ink-faint">
                <span>Enter your character&apos;s skill (1–300) for any professions you have. Saved automatically.</span>
                {hasAnySkillConfigured ? (
                  <button
                    type="button"
                    onClick={clearAllSkills}
                    className="text-ink-faint hover:text-loss"
                  >
                    Clear all
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SKILL_PROFESSION_ORDER.map((name) => (
                  <label
                    key={name}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                      mySkills[name]
                        ? "border-profit/40 bg-profit/8 text-ink"
                        : "border-line bg-raised text-ink-dim"
                    }`}
                  >
                    <span className="truncate font-medium">{name}</span>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      placeholder="—"
                      value={mySkills[name] ?? ""}
                      onChange={(e) => updateProfessionSkill(name, e.target.value)}
                      className="font-mono-num w-14 rounded border border-line bg-ground px-1.5 py-0.5 text-right text-xs font-semibold text-gold placeholder:text-ink-faint focus:border-gold focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Search + Market Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] max-w-md flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search recipe, output, or reagent (e.g. Dreamfoil, Flask)…"
              className="w-full rounded-lg border border-line bg-ground py-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-faint focus:border-gold/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleHideCooldowns}
              title="Hide cooldown crafts (Transmutations, Mooncloth, Salt Shaker, etc. — from game data)"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                hideCooldowns
                  ? "border-amber/50 bg-amber/15 text-amber"
                  : "border-line bg-ground text-ink-faint hover:text-ink"
              }`}
            >
              <Clock size={12} />
              Hide cooldowns
            </button>
            <button
              type="button"
              onClick={() => setProfitableOnly((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                profitableOnly
                  ? "border-profit/40 bg-profit/12 text-profit"
                  : "border-line bg-ground text-ink-faint hover:text-ink"
              }`}
            >
              Profitable only
            </button>
            <button
              type="button"
              onClick={() => setHideSpikes((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                hideSpikes
                  ? "border-gold/40 bg-gold/12 text-gold"
                  : "border-line bg-ground text-ink-faint hover:text-ink"
              }`}
            >
              Hide thin spikes
            </button>
            <button
              type="button"
              onClick={() => setMinLiquidity((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                minLiquidity
                  ? "border-gold/40 bg-gold/12 text-gold"
                  : "border-line bg-ground text-ink-faint hover:text-ink"
              }`}
            >
              Active supply only
            </button>
            {!isSingleProfession ? (
              <button
                type="button"
                onClick={() => setCategoriesOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  categoriesOpen || hiddenInActiveCount > 0
                    ? "border-gold/45 bg-gold/12 text-gold"
                    : "border-line bg-ground text-ink-faint hover:text-ink"
                }`}
              >
                <Filter size={12} />
                {hiddenInActiveCount > 0 ? `Categories (${hiddenInActiveCount} hidden)` : "Categories"}
              </button>
            ) : null}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort crafts by"
              className="rounded-lg border border-line bg-ground px-2.5 py-1.5 text-xs font-medium text-ink focus:border-gold/60 focus:outline-none"
            >
              <option value="profit">Sort: Net Profit</option>
              <option value="roi">Sort: ROI %</option>
              <option value="supply">Sort: AH Listings</option>
              <option value="skill">Sort: Skill Level</option>
              <option value="cost">Sort: Lowest Cost</option>
            </select>
          </div>
        </div>

        {/* Per-Profession Category Exclusion Chips */}
        {isSingleProfession || categoriesOpen ? (
          <div className="flex flex-col gap-2 border-t border-line/70 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 text-ink-faint">
                <Filter size={12} className="text-gold" />
                <span className="font-semibold tracking-wider uppercase">
                  {isSingleProfession ? `${profession} categories` : "Recipe categories"}
                </span>
                <span>— click any category to hide it</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {gearCategoryKeys.length >= 4 ? (
                  <button
                    type="button"
                    onClick={() => excludeCategoryBatch(gearCategoryKeys, !allGearExcluded)}
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      allGearExcluded
                        ? "border-amber/50 bg-amber/15 text-amber"
                        : "border-line bg-ground text-ink-dim hover:text-ink"
                    }`}
                  >
                    {allGearExcluded ? "Show gear slots" : `Hide all gear (${gearCategoryKeys.length})`}
                  </button>
                ) : null}
                {hiddenInActiveCount > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      excludeCategoryBatch(
                        activeCategories.map((c) => c.key),
                        false,
                      )
                    }
                    className="rounded border border-line px-2 py-0.5 text-[11px] text-ink-dim hover:text-gold"
                  >
                    Show all ({hiddenInActiveCount} hidden)
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(showAllCatsForProf || activeCategories.length <= 14
                ? activeCategories
                : activeCategories.slice(0, 12)
              ).map((cat) => {
                const isExcluded = excludedCats.has(cat.key);
                const label = isSingleProfession
                  ? cat.categoryName
                  : `${cat.professionName}: ${cat.categoryName}`;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => toggleCategoryExcluded(cat.key)}
                    aria-pressed={!isExcluded}
                    title={isExcluded ? `Show ${label}` : `Hide ${label}`}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      isExcluded
                        ? "border-line/70 bg-ground/40 text-ink-faint line-through hover:border-line-strong hover:text-ink-dim"
                        : cat.isCooldownCat
                          ? "border-amber/35 bg-amber/10 text-amber hover:bg-amber/20"
                          : "border-line-strong/70 bg-panel/60 text-ink-dim hover:border-gold/40 hover:text-ink"
                    }`}
                  >
                    {isExcluded ? <EyeOff size={11} /> : null}
                    <span>{label}</span>
                    <span className="font-mono-num text-[10px] opacity-70">{cat.count}</span>
                  </button>
                );
              })}
              {activeCategories.length > 14 ? (
                <button
                  type="button"
                  onClick={() => setShowAllCatsForProf((v) => !v)}
                  className="rounded-md border border-line bg-ground px-2.5 py-1 text-[11px] font-medium text-gold hover:border-gold/40"
                >
                  {showAllCatsForProf
                    ? "Show fewer"
                    : `+${activeCategories.length - 12} more categories`}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Main Grid: Crafting Table + Optional Shopping List */}
      <div className={`grid gap-6 ${shoppingSummary.entries.length > 0 ? "xl:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
        <div className="overflow-hidden rounded-xl border border-line bg-raised">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-ink-dim">
              {data.recipes.length === 0
                ? "Recipe catalog not synced yet. Run /api/cron/sync-recipes to populate WoW: Forever crafts."
                : "No eligible flips match your current profession level and filters. Try toggling Active supply only or Profitable only."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-rail/70 text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
                    <th className="py-3 pl-4 pr-2">Craft</th>
                    <th className="px-3 py-3">Skill</th>
                    <th className="px-3 py-3">Mat Cost</th>
                    <th className="px-3 py-3">Sell (Buyout)</th>
                    <th className="px-3 py-3">Net Profit</th>
                    <th className="px-3 py-3">ROI</th>
                    <th className="px-3 py-3">Listings</th>
                    <th className="py-3 pl-2 pr-4 text-right">Queue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {filtered.slice(0, 120).map((recipe) => {
                    const isExpanded = expandedId === recipe.recipeId;
                    const queued = cart[recipe.recipeId] ?? 0;
                    const histState = historyCache[recipe.craftedItemId];
                    const userSkill = mySkills[recipe.professionName];

                    return (
                      <Fragment key={recipe.recipeId}>
                        <tr
                          onClick={() => toggleExpand(recipe)}
                          className={`cursor-pointer transition-colors ${
                            isExpanded ? "bg-panel/70" : "hover:bg-panel/40"
                          }`}
                        >
                          <td className="py-3 pl-4 pr-2">
                            <div className="flex items-center gap-3">
                              <span className="text-ink-faint">
                                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                              </span>
                              {recipe.iconUrl ? (
                                <Image
                                  src={recipe.iconUrl}
                                  alt={recipe.craftedItemName}
                                  width={32}
                                  height={32}
                                  className="h-8 w-8 shrink-0 rounded-md border border-line-strong"
                                />
                              ) : (
                                <div className="h-8 w-8 shrink-0 rounded-md border border-line bg-ground" />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`truncate font-semibold ${qualityColorClass(recipe.craftedQuality)}`}
                                  >
                                    {recipe.craftedItemName}
                                  </span>
                                  {recipe.craftedQty > 1 ? (
                                    <span className="font-mono-num rounded bg-panel px-1.5 py-0.5 text-[10px] font-semibold text-gold">
                                      ×{recipe.craftedQty}
                                    </span>
                                  ) : null}
                                  {recipe.isCooldown ? (
                                    <span
                                      className="inline-flex items-center gap-0.5 rounded bg-amber/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber"
                                      title={
                                        recipe.cooldownHours
                                          ? `${recipe.cooldownHours}h cooldown (from game data) — use Hide cooldowns to filter out`
                                          : "Cooldown craft (use Hide cooldowns to filter out)"
                                      }
                                    >
                                      <Clock size={10} />
                                      {formatCooldownLabel(recipe.cooldownHours)}
                                    </span>
                                  ) : null}
                                  {recipe.usesCraftChain ? (
                                    <span
                                      className="inline-flex items-center gap-0.5 rounded bg-profit/12 px-1.5 py-0.5 text-[10px] font-semibold text-profit"
                                      title="Cheaper when crafting intermediate reagent yourself"
                                    >
                                      <Sparkles size={10} />
                                      Chain
                                    </span>
                                  ) : null}
                                  {recipe.spikeWarning ? (
                                    <span
                                      className="inline-flex items-center gap-0.5 rounded bg-amber/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber"
                                      title="Output price looks abnormally spiked vs 7d average or thin supply"
                                    >
                                      <AlertTriangle size={10} />
                                      Spike
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-0.5 text-[11px] text-ink-faint">
                                  {recipe.professionName}
                                  {recipe.categoryName ? ` · ${recipe.categoryName}` : ""}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <SkillBadge recipe={recipe} userSkill={userSkill} />
                          </td>
                          <td className="px-3 py-3">
                            <CoinValue copper={recipe.smartReagentCost} />
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-col">
                              <CoinValue copper={recipe.outputBuyout} />
                              {recipe.outputPctVs7d !== null ? (
                                <span
                                  className={`font-mono-num text-[10px] ${
                                    recipe.outputPctVs7d >= 10
                                      ? "text-profit"
                                      : recipe.outputPctVs7d <= -10
                                        ? "text-loss"
                                        : "text-ink-faint"
                                  }`}
                                >
                                  {recipe.outputPctVs7d > 0 ? "+" : ""}
                                  {recipe.outputPctVs7d.toFixed(0)}% vs 7d
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-3 py-3 font-semibold">
                            <CoinValue copper={recipe.netProfit} signed />
                          </td>
                          <td className="font-mono-num px-3 py-3 text-xs font-semibold">
                            {recipe.roiPct !== null ? (
                              <span
                                className={
                                  recipe.roiPct >= 25
                                    ? "text-profit"
                                    : recipe.roiPct > 0
                                      ? "text-gold"
                                      : "text-loss"
                                }
                              >
                                {recipe.roiPct > 0 ? "+" : ""}
                                {recipe.roiPct.toFixed(0)}%
                              </span>
                            ) : (
                              <span className="text-ink-faint">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <LiquidityBadge level={recipe.liquidity} auctions={recipe.outputAuctions} />
                          </td>
                          <td
                            className="py-3 pl-2 pr-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1 rounded-lg border border-line bg-ground p-0.5">
                              {queued > 0 ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => updateCart(recipe.recipeId, -1)}
                                    className="rounded p-1 text-ink-dim hover:bg-panel hover:text-ink"
                                    aria-label="Decrease craft quantity"
                                  >
                                    <Minus size={12} />
                                  </button>
                                  <span className="font-mono-num min-w-[20px] text-center text-xs font-semibold text-gold">
                                    {queued}
                                  </span>
                                </>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => updateCart(recipe.recipeId, 1)}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-gold hover:bg-gold/15"
                                aria-label="Add to shopping list"
                              >
                                <Plus size={12} />
                                {queued === 0 ? "Add" : null}
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isExpanded ? (
                          <tr className="bg-ground/75">
                            <td colSpan={8} className="p-4">
                              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                                {/* Reagent Breakdown */}
                                <div className="flex flex-col gap-3">
                                  <div className="flex items-center justify-between">
                                    <h3 className="text-xs font-semibold tracking-wider text-ink-faint uppercase">
                                      Reagent Cost Breakdown
                                    </h3>
                                    <div className="flex items-center gap-3 text-xs">
                                      <Link
                                        href={`/items/${recipe.craftedItemId}`}
                                        className="inline-flex items-center gap-1 font-medium text-gold hover:underline"
                                      >
                                        <TrendingUp size={12} />
                                        Full trend page
                                      </Link>
                                      <a
                                        href={wowheadClassicUrl(recipe.craftedItemId)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-ink-dim hover:text-ink"
                                      >
                                        Wowhead
                                        <ArrowUpRight size={12} />
                                      </a>
                                    </div>
                                  </div>

                                  <div className="divide-y divide-line/50 rounded-xl border border-line bg-raised">
                                    {recipe.reagents.map((r) => (
                                      <div
                                        key={r.itemId}
                                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                                      >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                          {r.iconUrl ? (
                                            <Image
                                              src={r.iconUrl}
                                              alt={r.itemName}
                                              width={24}
                                              height={24}
                                              className="h-6 w-6 shrink-0 rounded border border-line"
                                            />
                                          ) : null}
                                          <div className="min-w-0">
                                            <Link
                                              href={`/items/${r.itemId}`}
                                              className={`truncate font-medium hover:underline ${qualityColorClass(r.quality)}`}
                                            >
                                              {r.quantity}× {r.itemName}
                                            </Link>
                                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-ink-faint">
                                              {r.source === "vendor" ? (
                                                <span className="rounded bg-panel px-1.5 py-0.5 text-ink-dim">
                                                  Vendor price
                                                </span>
                                              ) : r.source === "craft" && r.craftAlternative ? (
                                                <span className="rounded bg-profit/15 px-1.5 py-0.5 font-medium text-profit">
                                                  Craft via {r.craftAlternative.professionName} (save{" "}
                                                  <CoinValue copper={r.craftAlternative.savingsPerUnit} />/ea)
                                                </span>
                                              ) : (
                                                <span>AH supply: {r.supply.toLocaleString()}</span>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                        <div className="text-right">
                                          <CoinValue copper={r.lineCost} />
                                          {r.quantity > 1 && r.unitCost !== null ? (
                                            <div className="text-[10px] text-ink-faint">
                                              <CoinValue copper={r.unitCost} /> ea
                                            </div>
                                          ) : null}
                                        </div>
                                      </div>
                                    ))}
                                    <div className="flex items-center justify-between bg-rail/60 px-3 py-2 text-xs">
                                      <span className="text-ink-faint">
                                        5% AH Cut on <CoinValue copper={recipe.grossRevenue} />
                                      </span>
                                      <CoinValue copper={recipe.ahCut ? -recipe.ahCut : null} signed />
                                    </div>
                                  </div>
                                </div>

                                {/* Inline Trend Graph */}
                                <div className="rounded-xl border border-line bg-raised p-4">
                                  <div className="mb-3 flex items-center justify-between">
                                    <h3 className="text-xs font-semibold tracking-wider text-ink-faint uppercase">
                                      {recipe.craftedItemName} — Price &amp; Supply Trend
                                    </h3>
                                    <span className="text-[11px] text-ink-faint">
                                      {recipe.outputSupply.toLocaleString()} units listed
                                    </span>
                                  </div>
                                  {histState === "loading" || !histState ? (
                                    <div className="flex h-[200px] items-center justify-center text-xs text-ink-faint">
                                      Loading hourly price history…
                                    </div>
                                  ) : histState === "error" ? (
                                    <div className="text-xs text-loss">Could not load trend history.</div>
                                  ) : (
                                    <PriceTrendChart history={histState.history} compact />
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Sticky Shopping List Sidebar */}
        {shoppingSummary.entries.length > 0 ? (
          <aside className="flex flex-col gap-4 self-start rounded-xl border border-gold/35 bg-raised p-4 xl:sticky xl:top-6">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart size={16} className="text-gold" />
                <h2 className="font-display text-sm font-bold text-ink">Craft &amp; Buy List</h2>
              </div>
              <button
                type="button"
                onClick={() => setCart({})}
                className="inline-flex items-center gap-1 text-xs text-ink-faint hover:text-loss"
              >
                <Trash2 size={12} />
                Clear
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              {shoppingSummary.entries.map(({ recipe, qty }) => (
                <div
                  key={recipe.recipeId}
                  className="flex items-center justify-between gap-2 rounded-lg bg-ground/70 px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-ink">
                    {qty}× {recipe.craftedItemName}
                  </span>
                  <div className="flex items-center gap-2">
                    <CoinValue copper={(recipe.netProfit ?? 0) * qty} signed />
                    <button
                      type="button"
                      onClick={() => updateCart(recipe.recipeId, -qty)}
                      className="text-ink-faint hover:text-loss"
                      aria-label={`Remove ${recipe.craftedItemName}`}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {shoppingSummary.ahMats.length > 0 ? (
              <div className="flex flex-col gap-2">
                <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
                  Buy on Auction House ({shoppingSummary.ahMats.length})
                </div>
                <div className="max-h-56 divide-y divide-line/50 overflow-y-auto rounded-lg border border-line bg-ground/60">
                  {shoppingSummary.ahMats.map((mat) => (
                    <div key={mat.itemId} className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
                      <span className="truncate text-ink">
                        <span className="font-mono-num font-semibold text-gold">{mat.qty}×</span> {mat.name}
                      </span>
                      <CoinValue copper={mat.qty * mat.unitCost} />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {shoppingSummary.vendorMats.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
                  Buy from Vendor ({shoppingSummary.vendorMats.length})
                </div>
                <div className="rounded-lg border border-line bg-ground/40 px-2.5 py-1.5 text-xs text-ink-dim">
                  {shoppingSummary.vendorMats.map((m) => (
                    <div key={m.itemId} className="flex justify-between py-0.5">
                      <span>
                        {m.qty}× {m.name}
                      </span>
                      <CoinValue copper={m.qty * m.unitCost} />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5 border-t border-line pt-3 text-xs">
              <div className="flex justify-between text-ink-dim">
                <span>Total Material Cost</span>
                <CoinValue copper={shoppingSummary.totalCost} />
              </div>
              <div className="flex justify-between text-ink-dim">
                <span>Expected Revenue (after 5%)</span>
                <CoinValue copper={shoppingSummary.totalGross - shoppingSummary.totalAhCut} />
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold">
                <span className="text-ink">Expected Net Profit</span>
                <CoinValue copper={shoppingSummary.totalProfit} signed />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => copyShoppingList("auctionator")}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gold/40 bg-gold/15 px-3 py-2 text-xs font-semibold text-gold transition-colors hover:bg-gold/25"
              >
                {copiedMode === "auctionator" ? <Check size={13} /> : <Copy size={13} />}
                {copiedMode === "auctionator" ? "Copied!" : "Auctionator"}
              </button>
              <button
                type="button"
                onClick={() => copyShoppingList("tsm")}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
              >
                {copiedMode === "tsm" ? <Check size={13} /> : <Copy size={13} />}
                {copiedMode === "tsm" ? "Copied!" : "TSM IDs"}
              </button>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
