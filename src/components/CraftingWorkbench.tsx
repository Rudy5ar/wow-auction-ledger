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
  RotateCcw,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";

import { CoinValue } from "@/components/CoinValue";
import { PriceTrendChart } from "@/components/PriceTrendChart";
import {
  formatRelativeTime,
  qualityBorderClass,
  qualityColorClass,
  wowheadClassicUrl,
} from "@/lib/format";
import type { CraftProfitRow, DashboardPayload } from "@/lib/profit/engine";
import type { ItemDetailPayload } from "@/lib/profit/itemHistory";

type SortKey = "profit" | "roi" | "supply" | "cost" | "skill";

const CONSUMABLE_PROFS = new Set([
  "Alchemy",
  "Cooking",
  "Enchanting",
  "Engineering",
  "First Aid",
  "Poisons",
]);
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
    orange: "border-[#D97736]/60 bg-[#D97736]/15 text-[#F09A5E]",
    yellow: "border-gold/50 bg-gold/12 text-gold",
    green: "border-profit/50 bg-profit/12 text-profit",
    grey: "border-line bg-inset text-ink-faint",
    unknown: "border-line bg-inset text-ink-dim",
  };

  const dotStyles: Record<SkillDifficulty, string> = {
    orange: "bg-[#F09A5E]",
    yellow: "bg-gold",
    green: "bg-profit",
    grey: "bg-ink-faint",
    unknown: "bg-ink-faint",
  };

  const title =
    diff === "orange"
      ? `Requires ${recipe.requiredSkill} — Guaranteed skill-up (Orange)`
      : diff === "yellow"
        ? `Requires ${recipe.requiredSkill} — Likely skill-up (Yellow)`
        : diff === "green"
          ? `Requires ${recipe.requiredSkill} — Chance to skill-up (Green)`
          : diff === "grey"
            ? `Requires ${recipe.requiredSkill} — No skill-up (Grey)`
            : recipe.professionId === 0
              ? "No profession required"
              : `Requires ${recipe.professionName} ${recipe.requiredSkill}`;

  return (
    <span
      title={title}
      className={`font-mono-num inline-flex items-center gap-2 rounded border px-2 py-1 text-xs font-medium ${badgeStyles[diff]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyles[diff]}`} aria-hidden />
      {recipe.professionId === 0 ? "Any" : recipe.requiredSkill}
    </span>
  );
}

function LiquidityBadge({ level, auctions }: { level: CraftProfitRow["liquidity"]; auctions: number }) {
  const styles =
    level === "high"
      ? "border-profit/40 bg-profit/10 text-profit"
      : level === "medium"
        ? "border-gold/40 bg-gold/10 text-gold"
        : "border-line bg-inset text-ink-faint";
  return (
    <span
      className={`font-mono-num inline-flex items-center gap-2 rounded border px-2 py-1 text-xs font-medium ${styles}`}
      title={`${auctions} active Auction House listings`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          level === "high" ? "bg-profit" : level === "medium" ? "bg-gold" : "bg-ink-faint"
        }`}
        aria-hidden
      />
      {auctions}
    </span>
  );
}

function ChartSkeleton() {
  return (
    <div className="flex h-[200px] flex-col justify-between py-2" aria-busy="true" aria-label="Loading hourly price history">
      <div className="flex items-center justify-between">
        <div className="skeleton-bar h-3 w-40 rounded" />
        <div className="skeleton-bar h-6 w-24 rounded" />
      </div>
      <div className="flex flex-1 items-end gap-2 border-b border-line pt-4 pb-2">
        {[42, 58, 52, 74, 66, 84, 70, 62, 78, 88, 64, 72].map((pct, i) => (
          <div
            key={i}
            className="skeleton-bar flex-1 rounded-t"
            style={{ height: `${pct}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between pt-2">
        <div className="skeleton-bar h-3 w-12 rounded" />
        <div className="skeleton-bar h-3 w-12 rounded" />
        <div className="skeleton-bar h-3 w-12 rounded" />
      </div>
    </div>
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
  const [historyCache, setHistoryCache] = useState<
    Record<number, ItemDetailPayload | "loading" | "error">
  >({});
  const [cart, setCart] = useState<Record<number, number>>({});
  const [copiedMode, setCopiedMode] = useState<"auctionator" | "tsm" | null>(null);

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

  function resetAllFilters() {
    setSearch("");
    setProfitableOnly(false);
    setHideSpikes(false);
    setMinLiquidity(false);
    setHideCooldowns(false);
    setSkillUpsOnly(false);
    saveExcludedCats(new Set());
  }

  const configuredSkills = useMemo(() => Object.entries(mySkills), [mySkills]);
  const hasAnySkillConfigured = configuredSkills.length > 0;
  const isSingleProfession = profession !== "all" && profession !== "consumables";
  const isSkillProfession = isSingleProfession && SKILL_PROFESSION_ORDER.includes(profession);
  const activeProfSkill = isSkillProfession ? mySkills[profession] : undefined;

  const professions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of data.recipes) {
      counts.set(r.professionName, (counts.get(r.professionName) ?? 0) + 1);
    }
    return ALL_PROFESSION_ORDER.filter((name) => counts.has(name)).map(
      (name) => [name, counts.get(name) ?? 0] as const,
    );
  }, [data.recipes]);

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

      if (eligibleOnly && hasAnySkillConfigured && r.professionId !== 0) {
        const userSkill = mySkills[r.professionName];
        if (isSingleProfession) {
          if (userSkill !== undefined && r.requiredSkill > userSkill) return false;
        } else {
          if (userSkill === undefined || r.requiredSkill > userSkill) return false;
        }
      }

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
        const hay =
          `${r.recipeName} ${r.craftedItemName} ${r.professionName} ${r.categoryName ?? ""} ${r.reagents.map((x) => x.itemName).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "roi") return (b.roiPct ?? -9999) - (a.roiPct ?? -9999);
      if (sortBy === "supply") return b.outputAuctions - a.outputAuctions;
      if (sortBy === "cost") {
        return (
          (a.smartReagentCost ?? Number.MAX_SAFE_INTEGER) -
          (b.smartReagentCost ?? Number.MAX_SAFE_INTEGER)
        );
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

  async function fetchItemHistory(itemId: number) {
    setHistoryCache((prev) => ({ ...prev, [itemId]: "loading" }));
    try {
      const res = await fetch(`/api/items/${itemId}/history?days=30`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as ItemDetailPayload;
      setHistoryCache((prev) => ({ ...prev, [itemId]: json }));
    } catch {
      setHistoryCache((prev) => ({ ...prev, [itemId]: "error" }));
    }
  }

  async function toggleExpand(recipe: CraftProfitRow) {
    if (expandedId === recipe.recipeId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(recipe.recipeId);
    const itemId = recipe.craftedItemId;
    if (historyCache[itemId] && historyCache[itemId] !== "error") return;
    await fetchItemHistory(itemId);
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

  const topFlip = filtered[0] ?? null;

  return (
    <div className="flex flex-col gap-6">
      {/* Asymmetric Ledger Masthead + Live Market Ticker */}
      <section className="flex flex-col justify-between gap-4 border-b border-line pb-6 lg:flex-row lg:items-end">
        <div className="max-w-xl">
          <h1 className="heading-1">Crafting Ledger</h1>
          <p className="body-1 mt-2">
            Buy reagents on <span className="font-medium text-ink">{data.market.rulesetName} · Alliance</span>,
            craft, and list after the {(data.market.ahCutBps / 100).toFixed(0)}% Auction House cut.
          </p>
        </div>

        {/* Unified Market Strip (replaces 4 generic KPI boxes) */}
        <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-raised sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <button
            type="button"
            disabled={!topFlip}
            onClick={() => topFlip && toggleExpand(topFlip)}
            className="ledger-interactive flex flex-col items-start px-4 py-3 text-left hover:bg-panel disabled:cursor-default disabled:hover:bg-raised"
          >
            <span className="label-1">Top Margin</span>
            <span className="mt-1 text-base font-semibold">
              <CoinValue copper={topFlip?.netProfit ?? data.stats.topProfitCopper} signed />
            </span>
            <span className="caption-1 mt-1 max-w-[160px] truncate text-ink-dim">
              {topFlip?.craftedItemName ?? "None matching"}
            </span>
          </button>

          <div className="flex flex-col px-4 py-3">
            <span className="label-1">Matching</span>
            <span className="font-mono-num mt-1 text-base font-semibold text-profit">
              {filtered.length.toLocaleString()}
              <span className="ml-1 text-xs font-normal text-ink-faint">
                / {data.stats.totalRecipes.toLocaleString()}
              </span>
            </span>
            <span className="caption-1 mt-1">
              {hasAnySkillConfigured && eligibleOnly ? "At your skills" : "Indexed recipes"}
            </span>
          </div>

          <div className="flex flex-col px-4 py-3">
            <span className="label-1">AH Snapshot</span>
            <span className="font-mono-num mt-1 text-base font-semibold text-ink">
              {formatRelativeTime(data.market.lastIngestedAt)}
            </span>
            <span className="caption-1 mt-1">
              {data.stats.pricedItems.toLocaleString()} priced items
            </span>
          </div>

          <div className="flex flex-col px-4 py-3">
            <span className="label-1">Queued Profit</span>
            <span className="mt-1 text-base font-semibold">
              {shoppingSummary.entries.length > 0 ? (
                <CoinValue copper={shoppingSummary.totalProfit} signed />
              ) : (
                <span className="font-mono-num text-ink-faint">0 queued</span>
              )}
            </span>
            <span className="caption-1 mt-1">
              {shoppingSummary.entries.length > 0
                ? `${shoppingSummary.entries.length} ${shoppingSummary.entries.length === 1 ? "craft" : "crafts"}`
                : "Add rows below"}
            </span>
          </div>
        </div>
      </section>

      {/* Profession Strip + Filter Bar */}
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-raised p-4">
        {/* Profession Tabs */}
        <div
          className="flex flex-wrap items-center gap-1 border-b border-line pb-3"
          role="tablist"
          aria-label="Professions"
        >
          {[
            { key: "consumables", label: "Consumables" },
            { key: "all", label: "All Professions" },
            ...professions.map(([name, cnt]) => {
              const lvl = mySkills[name];
              return {
                key: name,
                label: lvl ? `${name} · ${lvl}` : `${name} (${cnt})`,
                hasSkill: Boolean(lvl),
              };
            }),
          ].map((tab) => {
            const active = profession === tab.key;
            const hasSkill = "hasSkill" in tab && tab.hasSkill;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setProfession(tab.key);
                  setShowAllCatsForProf(false);
                }}
                className={`ledger-interactive min-h-9 rounded border px-3 py-1 text-xs font-semibold ${
                  active
                    ? "border-gold bg-panel text-gold"
                    : hasSkill
                      ? "border-profit/40 bg-inset text-profit hover:border-profit"
                      : "border-transparent bg-transparent text-ink-dim hover:border-line hover:bg-inset hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search + Filter Controls + Sort */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] max-w-md flex-1">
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
              placeholder="Search recipe, output, or reagent (e.g. Salt, Flask, Dreamfoil)…"
              aria-label="Search recipes or reagents"
              className="ledger-interactive h-10 w-full rounded border border-line bg-inset pl-9 pr-8 text-sm text-ink placeholder:text-ink-faint focus:border-gold focus:outline-none"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="ledger-interactive absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-faint hover:text-ink"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleHideCooldowns}
              aria-pressed={hideCooldowns}
              title="Hide cooldown crafts (Transmutations, Mooncloth, Salt Shaker — from game data)"
              className={`ledger-interactive inline-flex h-10 items-center gap-2 rounded border px-3 text-xs font-medium ${
                hideCooldowns
                  ? "border-amber bg-amber/15 text-amber"
                  : "border-line bg-inset text-ink-dim hover:border-line-strong hover:text-ink"
              }`}
            >
              <Clock size={14} strokeWidth={1.75} aria-hidden />
              Hide cooldowns
            </button>
            <button
              type="button"
              onClick={() => setProfitableOnly((v) => !v)}
              aria-pressed={profitableOnly}
              className={`ledger-interactive inline-flex h-10 items-center rounded border px-3 text-xs font-medium ${
                profitableOnly
                  ? "border-profit/60 bg-profit/12 text-profit"
                  : "border-line bg-inset text-ink-dim hover:border-line-strong hover:text-ink"
              }`}
            >
              Profitable only
            </button>
            <button
              type="button"
              onClick={() => setHideSpikes((v) => !v)}
              aria-pressed={hideSpikes}
              className={`ledger-interactive inline-flex h-10 items-center rounded border px-3 text-xs font-medium ${
                hideSpikes
                  ? "border-gold/60 bg-gold/12 text-gold"
                  : "border-line bg-inset text-ink-dim hover:border-line-strong hover:text-ink"
              }`}
            >
              Hide spikes
            </button>
            <button
              type="button"
              onClick={() => setMinLiquidity((v) => !v)}
              aria-pressed={minLiquidity}
              className={`ledger-interactive inline-flex h-10 items-center rounded border px-3 text-xs font-medium ${
                minLiquidity
                  ? "border-gold/60 bg-gold/12 text-gold"
                  : "border-line bg-inset text-ink-dim hover:border-line-strong hover:text-ink"
              }`}
            >
              Active supply
            </button>
            {!isSingleProfession ? (
              <button
                type="button"
                onClick={() => setCategoriesOpen((v) => !v)}
                aria-expanded={categoriesOpen}
                className={`ledger-interactive inline-flex h-10 items-center gap-2 rounded border px-3 text-xs font-medium ${
                  categoriesOpen || hiddenInActiveCount > 0
                    ? "border-gold/60 bg-gold/12 text-gold"
                    : "border-line bg-inset text-ink-dim hover:border-line-strong hover:text-ink"
                }`}
              >
                <Filter size={14} strokeWidth={1.75} aria-hidden />
                {hiddenInActiveCount > 0 ? `Categories (${hiddenInActiveCount} hidden)` : "Categories"}
              </button>
            ) : null}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort crafts by"
              className="ledger-interactive h-10 rounded border border-line bg-inset px-3 text-xs font-medium text-ink focus:border-gold focus:outline-none"
            >
              <option value="profit">Sort: Net profit</option>
              <option value="roi">Sort: ROI %</option>
              <option value="supply">Sort: Listings</option>
              <option value="skill">Sort: Skill level</option>
              <option value="cost">Sort: Lowest cost</option>
            </select>
          </div>
        </div>

        {/* Character Profession Level Strip */}
        <div className="flex flex-col gap-3 rounded border border-line bg-inset px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {isSkillProfession ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Hammer size={14} strokeWidth={1.75} className="text-gold" aria-hidden />
                <label htmlFor="single-prof-skill" className="font-semibold text-ink">
                  {profession} skill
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
                    className="font-mono-num h-8 w-20 rounded border border-line-strong bg-raised px-2 text-xs font-semibold text-gold placeholder:font-normal placeholder:text-ink-faint focus:border-gold focus:outline-none"
                  />
                  <span className="text-ink-faint">/ 300</span>
                </div>
                <div className="flex items-center gap-1">
                  {[75, 150, 225, 300].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateProfessionSkill(profession, String(preset))}
                      className={`ledger-interactive font-mono-num h-8 rounded border px-2 text-xs font-medium ${
                        activeProfSkill === preset
                          ? "border-gold bg-panel text-gold"
                          : "border-line bg-raised text-ink-dim hover:border-line-strong hover:text-ink"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  {activeProfSkill !== undefined ? (
                    <button
                      type="button"
                      onClick={() => updateProfessionSkill(profession, "")}
                      className="ledger-interactive h-8 rounded border border-line px-2 text-xs text-ink-dim hover:border-loss hover:text-loss"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Hammer size={14} strokeWidth={1.75} className="text-gold" aria-hidden />
                <span className="font-semibold text-ink">Character skills</span>
                {configuredSkills.length === 0 ? (
                  <span className="text-ink-faint">All levels shown (1–300)</span>
                ) : (
                  configuredSkills.map(([name, lvl]) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-2 rounded border border-profit/40 bg-profit/10 px-2 py-1 text-xs font-medium text-profit"
                    >
                      {name} <span className="font-mono-num font-semibold">{lvl}</span>
                      <button
                        type="button"
                        onClick={() => updateProfessionSkill(name, "")}
                        aria-label={`Remove ${name} skill`}
                        className="ledger-interactive text-profit/80 hover:text-loss"
                      >
                        <X size={12} strokeWidth={1.75} />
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
                    aria-pressed={eligibleOnly}
                    className={`ledger-interactive h-8 rounded border px-3 text-xs font-medium ${
                      eligibleOnly
                        ? "border-profit/60 bg-profit/12 text-profit"
                        : "border-line bg-raised text-ink-dim hover:text-ink"
                    }`}
                  >
                    Eligible only
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkillUpsOnly((v) => !v)}
                    aria-pressed={skillUpsOnly}
                    title="Hide grey crafts — show only recipes that still grant skill-ups"
                    className={`ledger-interactive h-8 rounded border px-3 text-xs font-medium ${
                      skillUpsOnly
                        ? "border-[#D97736] bg-[#D97736]/15 text-[#F09A5E]"
                        : "border-line bg-raised text-ink-dim hover:text-ink"
                    }`}
                  >
                    Skill-ups only
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => setSkillsDrawerOpen((v) => !v)}
                aria-expanded={skillsDrawerOpen}
                className="ledger-interactive h-8 rounded border border-gold/50 bg-panel px-3 text-xs font-semibold text-gold hover:border-gold"
              >
                {skillsDrawerOpen ? "Close skills" : hasAnySkillConfigured ? "Edit skills" : "Set skills"}
              </button>
            </div>
          </div>

          {skillsDrawerOpen ? (
            <div className="border-t border-line pt-3">
              <div className="mb-3 flex items-center justify-between text-xs text-ink-faint">
                <span>Enter your character&apos;s profession levels (1–300). Saved in this browser.</span>
                {hasAnySkillConfigured ? (
                  <button
                    type="button"
                    onClick={clearAllSkills}
                    className="ledger-interactive text-ink-dim hover:text-loss"
                  >
                    Clear all
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {SKILL_PROFESSION_ORDER.map((name) => (
                  <label
                    key={name}
                    className={`flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
                      mySkills[name]
                        ? "border-profit/40 bg-profit/10 text-ink"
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
                      className="font-mono-num w-14 rounded border border-line bg-inset px-2 py-1 text-right text-xs font-semibold text-gold placeholder:text-ink-faint focus:border-gold focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Category Exclusions */}
        {isSingleProfession || categoriesOpen ? (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-ink-faint">
                <Filter size={13} strokeWidth={1.75} className="text-gold" aria-hidden />
                <span className="label-1">
                  {isSingleProfession ? `${profession} categories` : "Categories"}
                </span>
                <span>Click to hide a category</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {gearCategoryKeys.length >= 4 ? (
                  <button
                    type="button"
                    onClick={() => excludeCategoryBatch(gearCategoryKeys, !allGearExcluded)}
                    className={`ledger-interactive rounded border px-2 py-1 text-xs font-medium ${
                      allGearExcluded
                        ? "border-amber bg-amber/15 text-amber"
                        : "border-line bg-inset text-ink-dim hover:text-ink"
                    }`}
                  >
                    {allGearExcluded ? "Show gear slots" : `Hide gear (${gearCategoryKeys.length})`}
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
                    className="ledger-interactive rounded border border-line px-2 py-1 text-xs text-ink-dim hover:border-gold hover:text-gold"
                  >
                    Show all ({hiddenInActiveCount} hidden)
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                    className={`ledger-interactive inline-flex items-center gap-2 rounded border px-2 py-1 text-xs font-medium ${
                      isExcluded
                        ? "border-line bg-inset text-ink-faint line-through hover:border-line-strong hover:text-ink-dim"
                        : cat.isCooldownCat
                          ? "border-amber/50 bg-amber/12 text-amber hover:border-amber"
                          : "border-line-strong bg-panel text-ink-dim hover:border-gold/60 hover:text-ink"
                    }`}
                  >
                    {isExcluded ? <EyeOff size={12} strokeWidth={1.75} aria-hidden /> : null}
                    <span>{label}</span>
                    <span className="font-mono-num text-ink-faint">{cat.count}</span>
                  </button>
                );
              })}
              {activeCategories.length > 14 ? (
                <button
                  type="button"
                  onClick={() => setShowAllCatsForProf((v) => !v)}
                  className="ledger-interactive rounded border border-line bg-inset px-2 py-1 text-xs font-medium text-gold hover:border-gold"
                >
                  {showAllCatsForProf ? "Show fewer" : `+${activeCategories.length - 12} more`}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {/* Main Ledger Table + Optional Sticky Buy & Craft Queue */}
      <div
        className={`grid gap-6 ${
          shoppingSummary.entries.length > 0 ? "xl:grid-cols-[minmax(0,1fr)_360px]" : ""
        }`}
      >
        <div className="overflow-hidden rounded-lg border border-line bg-raised">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
              <Hammer size={24} strokeWidth={1.75} className="text-ink-faint" aria-hidden />
              <div className="heading-2">
                {data.recipes.length === 0 ? "No recipes indexed yet" : "No matching crafts"}
              </div>
              <p className="body-1 max-w-md">
                {data.recipes.length === 0
                  ? "Run the recipe sync endpoint to load WoW: Forever professions and item conversions into the ledger."
                  : "Current filters or skill thresholds hid every recipe in this view."}
              </p>
              {data.recipes.length > 0 ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="ledger-interactive mt-2 inline-flex h-10 items-center gap-2 rounded border border-gold/60 bg-panel px-4 text-xs font-semibold text-gold hover:border-gold"
                >
                  <RotateCcw size={14} strokeWidth={1.75} aria-hidden />
                  Reset filters
                </button>
              ) : null}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-rail text-xs font-semibold tracking-wider text-ink-faint uppercase">
                    <th className="py-3 pl-4 pr-3">Craft</th>
                    <th className="px-3 py-3">Skill</th>
                    <th className="px-3 py-3 text-right">Mat Cost</th>
                    <th className="px-3 py-3 text-right">Buyout</th>
                    <th className="px-3 py-3 text-right">Net Profit</th>
                    <th className="px-3 py-3 text-right">ROI</th>
                    <th className="px-3 py-3 text-right">Listings</th>
                    <th className="py-3 pl-3 pr-4 text-right">Queue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.slice(0, 120).map((recipe) => {
                    const isExpanded = expandedId === recipe.recipeId;
                    const queued = cart[recipe.recipeId] ?? 0;
                    const histState = historyCache[recipe.craftedItemId];
                    const userSkill = mySkills[recipe.professionName];

                    return (
                      <Fragment key={recipe.recipeId}>
                        <tr
                          onClick={() => toggleExpand(recipe)}
                          className={`ledger-interactive cursor-pointer ${
                            isExpanded ? "bg-panel" : "hover:bg-panel/60"
                          }`}
                        >
                          <td className="py-3 pl-4 pr-3">
                            <div className="flex items-center gap-3">
                              <span className="text-ink-faint" aria-hidden>
                                {isExpanded ? (
                                  <ChevronDown size={14} strokeWidth={1.75} />
                                ) : (
                                  <ChevronRight size={14} strokeWidth={1.75} />
                                )}
                              </span>
                              {recipe.iconUrl ? (
                                <Image
                                  src={recipe.iconUrl}
                                  alt={recipe.craftedItemName}
                                  width={36}
                                  height={36}
                                  className={`wow-slot h-9 w-9 shrink-0 rounded border bg-inset ${qualityBorderClass(
                                    recipe.craftedQuality,
                                  )}`}
                                />
                              ) : (
                                <div className="h-9 w-9 shrink-0 rounded border border-line bg-inset" />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`truncate font-semibold ${qualityColorClass(
                                      recipe.craftedQuality,
                                    )}`}
                                  >
                                    {recipe.craftedItemName}
                                  </span>
                                  {recipe.craftedQty > 1 ? (
                                    <span className="font-mono-num rounded border border-line-strong bg-inset px-1.5 py-0.5 text-xs font-semibold text-gold">
                                      ×{recipe.craftedQty}
                                    </span>
                                  ) : null}
                                  {recipe.isCooldown ? (
                                    <span
                                      className="inline-flex items-center gap-1 rounded border border-amber/40 bg-amber/12 px-1.5 py-0.5 text-xs font-medium text-amber"
                                      title={
                                        recipe.cooldownHours
                                          ? `${recipe.cooldownHours}h cooldown (from game data)`
                                          : "Cooldown craft"
                                      }
                                    >
                                      <Clock size={11} strokeWidth={1.75} aria-hidden />
                                      {formatCooldownLabel(recipe.cooldownHours)}
                                    </span>
                                  ) : null}
                                  {recipe.usesCraftChain ? (
                                    <span
                                      className="inline-flex items-center gap-1 rounded border border-profit/40 bg-profit/10 px-1.5 py-0.5 text-xs font-medium text-profit"
                                      title="Cheaper when crafting intermediate reagent yourself"
                                    >
                                      <Sparkles size={11} strokeWidth={1.75} aria-hidden />
                                      Chain
                                    </span>
                                  ) : null}
                                  {recipe.spikeWarning ? (
                                    <span
                                      className="inline-flex items-center gap-1 rounded border border-amber/40 bg-amber/12 px-1.5 py-0.5 text-xs font-medium text-amber"
                                      title="Output price looks abnormally spiked vs 7d average or thin supply"
                                    >
                                      <AlertTriangle size={11} strokeWidth={1.75} aria-hidden />
                                      Spike
                                    </span>
                                  ) : null}
                                </div>
                                <div className="caption-1 mt-0.5">
                                  {recipe.professionName}
                                  {recipe.categoryName ? ` · ${recipe.categoryName}` : ""}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <SkillBadge recipe={recipe} userSkill={userSkill} />
                          </td>
                          <td className="px-3 py-3 text-right">
                            <CoinValue copper={recipe.smartReagentCost} />
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="flex flex-col items-end">
                              <CoinValue copper={recipe.outputBuyout} />
                              {recipe.outputPctVs7d !== null ? (
                                <span
                                  className={`font-mono-num text-xs ${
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
                          <td className="px-3 py-3 text-right font-semibold">
                            <CoinValue copper={recipe.netProfit} signed />
                          </td>
                          <td className="font-mono-num px-3 py-3 text-right text-xs font-semibold">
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
                          <td className="px-3 py-3 text-right">
                            <LiquidityBadge level={recipe.liquidity} auctions={recipe.outputAuctions} />
                          </td>
                          <td
                            className="py-3 pl-3 pr-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1 rounded border border-line bg-inset p-1">
                              {queued > 0 ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => updateCart(recipe.recipeId, -1)}
                                    className="ledger-interactive inline-flex h-7 w-7 items-center justify-center rounded text-ink-dim hover:bg-panel hover:text-ink"
                                    aria-label={`Remove one ${recipe.craftedItemName}`}
                                  >
                                    <Minus size={12} strokeWidth={1.75} />
                                  </button>
                                  <span className="font-mono-num min-w-[20px] text-center text-xs font-semibold text-gold">
                                    {queued}
                                  </span>
                                </>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => updateCart(recipe.recipeId, 1)}
                                className="ledger-interactive inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold text-gold hover:bg-panel"
                                aria-label={`Add ${recipe.craftedItemName} to buy list`}
                              >
                                <Plus size={12} strokeWidth={1.75} />
                                {queued === 0 ? "Queue" : null}
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isExpanded ? (
                          <tr className="bg-inset">
                            <td colSpan={8} className="p-4">
                              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                                {/* Reagent Breakdown */}
                                <div className="flex flex-col gap-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <h3 className="label-1">Reagent Breakdown</h3>
                                    <div className="flex items-center gap-4 text-xs">
                                      <Link
                                        href={`/items/${recipe.craftedItemId}`}
                                        className="ledger-interactive inline-flex items-center gap-1 font-medium text-gold hover:underline"
                                      >
                                        <TrendingUp size={13} strokeWidth={1.75} aria-hidden />
                                        Full trend
                                      </Link>
                                      <a
                                        href={wowheadClassicUrl(recipe.craftedItemId)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ledger-interactive inline-flex items-center gap-1 text-ink-dim hover:text-ink"
                                      >
                                        Wowhead
                                        <ArrowUpRight size={13} strokeWidth={1.75} aria-hidden />
                                      </a>
                                    </div>
                                  </div>

                                  <div className="divide-y divide-line rounded-lg border border-line bg-raised">
                                    {recipe.reagents.map((r) => (
                                      <div
                                        key={r.itemId}
                                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                                      >
                                        <div className="flex min-w-0 items-center gap-3">
                                          {r.iconUrl ? (
                                            <Image
                                              src={r.iconUrl}
                                              alt={r.itemName}
                                              width={28}
                                              height={28}
                                              className={`wow-slot h-7 w-7 shrink-0 rounded border bg-inset ${qualityBorderClass(
                                                r.quality,
                                              )}`}
                                            />
                                          ) : null}
                                          <div className="min-w-0">
                                            <Link
                                              href={`/items/${r.itemId}`}
                                              className={`truncate font-medium hover:underline ${qualityColorClass(
                                                r.quality,
                                              )}`}
                                            >
                                              {r.quantity}× {r.itemName}
                                            </Link>
                                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-faint">
                                              {r.source === "vendor" ? (
                                                <span className="rounded border border-line bg-inset px-1.5 py-0.5 text-ink-dim">
                                                  Vendor
                                                </span>
                                              ) : r.source === "craft" && r.craftAlternative ? (
                                                <span className="rounded border border-profit/40 bg-profit/10 px-1.5 py-0.5 font-medium text-profit">
                                                  Craft via {r.craftAlternative.professionName} (save{" "}
                                                  <CoinValue copper={r.craftAlternative.savingsPerUnit} /> ea)
                                                </span>
                                              ) : (
                                                <span>Supply: {r.supply.toLocaleString()}</span>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                        <div className="text-right">
                                          <CoinValue copper={r.lineCost} />
                                          {r.quantity > 1 && r.unitCost !== null ? (
                                            <div className="caption-1 mt-0.5">
                                              <CoinValue copper={r.unitCost} /> ea
                                            </div>
                                          ) : null}
                                        </div>
                                      </div>
                                    ))}
                                    <div className="flex items-center justify-between bg-rail px-3 py-2 text-xs">
                                      <span className="text-ink-dim">
                                        {(data.market.ahCutBps / 100).toFixed(0)}% AH cut on{" "}
                                        <CoinValue copper={recipe.grossRevenue} />
                                      </span>
                                      <CoinValue copper={recipe.ahCut ? -recipe.ahCut : null} signed />
                                    </div>
                                  </div>
                                </div>

                                {/* Inline Trend Graph */}
                                <div className="rounded-lg border border-line bg-raised p-4">
                                  <div className="mb-3 flex items-center justify-between gap-2">
                                    <h3 className="label-1 truncate">
                                      {recipe.craftedItemName} — Price &amp; Supply
                                    </h3>
                                    <span className="font-mono-num caption-1 shrink-0">
                                      {recipe.outputSupply.toLocaleString()} listed
                                    </span>
                                  </div>
                                  {histState === "loading" || !histState ? (
                                    <ChartSkeleton />
                                  ) : histState === "error" ? (
                                    <div className="flex h-[200px] flex-col items-center justify-center gap-2 rounded border border-line bg-inset p-4 text-center">
                                      <p className="text-xs text-loss">
                                        Could not load hourly price history for this item.
                                      </p>
                                      <button
                                        type="button"
                                        onClick={() => fetchItemHistory(recipe.craftedItemId)}
                                        className="ledger-interactive rounded border border-line-strong bg-raised px-3 py-1 text-xs font-medium text-ink hover:border-gold hover:text-gold"
                                      >
                                        Retry
                                      </button>
                                    </div>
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

        {/* Sticky Craft & Buy Queue */}
        {shoppingSummary.entries.length > 0 ? (
          <aside className="flex flex-col gap-4 self-start rounded-lg border border-gold/50 bg-raised p-4 xl:sticky xl:top-20">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart size={16} strokeWidth={1.75} className="text-gold" aria-hidden />
                <h2 className="heading-2">Craft &amp; Buy List</h2>
              </div>
              <button
                type="button"
                onClick={() => setCart({})}
                className="ledger-interactive inline-flex items-center gap-1 text-xs text-ink-dim hover:text-loss"
              >
                <Trash2 size={13} strokeWidth={1.75} aria-hidden />
                Clear queue
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {shoppingSummary.entries.map(({ recipe, qty }) => (
                <div
                  key={recipe.recipeId}
                  className="flex items-center justify-between gap-2 rounded border border-line bg-inset px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium text-ink">
                    <span className="font-mono-num text-gold">{qty}×</span> {recipe.craftedItemName}
                  </span>
                  <div className="flex items-center gap-2">
                    <CoinValue copper={(recipe.netProfit ?? 0) * qty} signed />
                    <button
                      type="button"
                      onClick={() => updateCart(recipe.recipeId, -qty)}
                      className="ledger-interactive text-ink-faint hover:text-loss"
                      aria-label={`Remove ${recipe.craftedItemName} from queue`}
                    >
                      <X size={13} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {shoppingSummary.ahMats.length > 0 ? (
              <div className="flex flex-col gap-2">
                <div className="label-1">Buy on Auction House ({shoppingSummary.ahMats.length})</div>
                <div className="max-h-56 divide-y divide-line overflow-y-auto rounded border border-line bg-inset">
                  {shoppingSummary.ahMats.map((mat) => (
                    <div
                      key={mat.itemId}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="truncate text-ink">
                        <span className="font-mono-num font-semibold text-gold">{mat.qty}×</span>{" "}
                        {mat.name}
                      </span>
                      <CoinValue copper={mat.qty * mat.unitCost} />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {shoppingSummary.vendorMats.length > 0 ? (
              <div className="flex flex-col gap-2">
                <div className="label-1">Buy from Vendor ({shoppingSummary.vendorMats.length})</div>
                <div className="divide-y divide-line rounded border border-line bg-inset text-xs text-ink-dim">
                  {shoppingSummary.vendorMats.map((m) => (
                    <div key={m.itemId} className="flex justify-between px-3 py-2">
                      <span>
                        {m.qty}× {m.name}
                      </span>
                      <CoinValue copper={m.qty * m.unitCost} />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-2 border-t border-line pt-3 text-xs">
              <div className="flex justify-between text-ink-dim">
                <span>Material cost</span>
                <CoinValue copper={shoppingSummary.totalCost} />
              </div>
              <div className="flex justify-between text-ink-dim">
                <span>Net revenue (after 5%)</span>
                <CoinValue copper={shoppingSummary.totalGross - shoppingSummary.totalAhCut} />
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold">
                <span className="text-ink">Expected profit</span>
                <CoinValue copper={shoppingSummary.totalProfit} signed />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => copyShoppingList("auctionator")}
                disabled={shoppingSummary.ahMats.length === 0}
                className="ledger-interactive inline-flex h-10 items-center justify-center gap-2 rounded border border-gold bg-gold/15 px-3 text-xs font-semibold text-gold hover:bg-gold/25 disabled:opacity-40"
              >
                {copiedMode === "auctionator" ? (
                  <Check size={14} strokeWidth={1.75} aria-hidden />
                ) : (
                  <Copy size={14} strokeWidth={1.75} aria-hidden />
                )}
                {copiedMode === "auctionator" ? "Copied" : "Copy Auctionator"}
              </button>
              <button
                type="button"
                onClick={() => copyShoppingList("tsm")}
                disabled={shoppingSummary.ahMats.length === 0}
                className="ledger-interactive inline-flex h-10 items-center justify-center gap-2 rounded border border-line-strong bg-panel px-3 text-xs font-semibold text-ink hover:border-gold hover:text-gold disabled:opacity-40"
              >
                {copiedMode === "tsm" ? (
                  <Check size={14} strokeWidth={1.75} aria-hidden />
                ) : (
                  <Copy size={14} strokeWidth={1.75} aria-hidden />
                )}
                {copiedMode === "tsm" ? "Copied" : "Copy TSM IDs"}
              </button>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
