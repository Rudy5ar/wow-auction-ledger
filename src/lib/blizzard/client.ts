import "server-only";

export const FOREVER_REGION = (process.env.BLIZZARD_REGION || "eu").toLowerCase();
export const FOREVER_DYNAMIC_NS = `dynamic-forever-${FOREVER_REGION}`;
export const FOREVER_STATIC_NS = `static-forever-${FOREVER_REGION}`;
export const FOREVER_LOCALE = FOREVER_REGION === "eu" ? "en_GB" : "en_US";
export const DEFAULT_AH_ID = 111; // EU Normal (PvE) Alliance Auction House
export const DEFAULT_RULESET_ID = 2; // EU Normal (PvE)

export const CRAFTING_PROFESSIONS = [
  { id: 171, name: "Alchemy", focus: "consumables" },
  { id: 185, name: "Cooking", focus: "consumables" },
  { id: 333, name: "Enchanting", focus: "consumables" },
  { id: 202, name: "Engineering", focus: "consumables" },
  { id: 129, name: "First Aid", focus: "consumables" },
  { id: 40, name: "Poisons", focus: "consumables" },
  { id: 186, name: "Mining", focus: "reagents" },
  { id: 164, name: "Blacksmithing", focus: "gear" },
  { id: 165, name: "Leatherworking", focus: "gear" },
  { id: 197, name: "Tailoring", focus: "gear" },
  { id: 356, name: "Fishing", focus: "reagents" },
  { id: 182, name: "Herbalism", focus: "reagents" },
  { id: 393, name: "Skinning", focus: "reagents" },
] as const;

export const CONSUMABLE_PROFESSION_IDS = new Set([171, 185, 333, 202, 129]);

// Common Classic / Forever vendor-sold crafting reagents so AH gougers don't distort crafting costs.
export const KNOWN_VENDOR_REAGENT_IDS = new Set<number>([
  3371, // Empty Vial
  3372, // Leaded Vial
  8925, // Crystal Vial
  18256, // Imbued Vial
  2320, // Coarse Thread
  2321, // Fine Thread
  4291, // Silken Thread
  8343, // Heavy Silken Thread
  14341, // Rune Thread
  2324, // Bleach
  2325, // Black Dye
  2604, // Red Dye
  2605, // Green Dye
  4340, // Gray Dye
  4341, // Yellow Dye
  4342, // Purple Dye
  6260, // Blue Dye
  6261, // Orange Dye
  10290, // Pink Dye
  2880, // Weak Flux
  3466, // Strong Flux
  3857, // Coal
  18567, // Elemental Flux
  4289, // Salt
  2678, // Mild Spices
  2692, // Hot Spices
  3713, // Soothing Spices
  159, // Refreshing Spring Water
  1179, // Ice Cold Milk
  1205, // Melon Juice
  2596, // Skin of Dwarven Stout
  2593, // Flask of Stormwind Tawny
  2594, // Flagon of Dwarven Honeymead
  4399, // Wooden Stock
  4400, // Heavy Stock
  4470, // Simple Wood
  11291, // Star Wood
  6217, // Copper Rod
  4471, // Flint and Tinder
  10647, // Engineer's Ink
  10648, // Blank Parchment
  39354, // Light Parchment
  2901, // Mining Pick
  5956, // Blacksmith Hammer
  6256, // Fishing Pole
]);

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getBlizzardAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.accessToken;
  }

  const clientId = process.env.BLIZZARD_CLIENT_ID?.trim();
  const clientSecret = process.env.BLIZZARD_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Missing BLIZZARD_CLIENT_ID or BLIZZARD_CLIENT_SECRET");
  }

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch("https://oauth.battle.net/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Blizzard OAuth failed: HTTP ${res.status}`);
  }

  const json = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    accessToken: json.access_token,
    expiresAt: Date.now() + json.expires_in * 1000,
  };
  return cachedToken.accessToken;
}

export interface BlizzardFetchResult<T> {
  data: T;
  lastModified: string | null;
}

export async function blizzardFetch<T>(
  path: string,
  namespace: string,
  options?: { timeoutMs?: number },
): Promise<BlizzardFetchResult<T>> {
  const sep = path.includes("?") ? "&" : "?";
  const url = `https://${FOREVER_REGION}.api.blizzard.com${path}${sep}namespace=${encodeURIComponent(namespace)}&locale=${encodeURIComponent(FOREVER_LOCALE)}`;
  const timeoutMs = options?.timeoutMs ?? 25_000;

  for (let attempt = 0; attempt <= 3; attempt++) {
    const token = await getBlizzardAccessToken();
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Accept-Encoding": "gzip",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await sleep(500 * 2 ** attempt);
      continue;
    }

    if (res.status === 401 && attempt === 0) {
      cachedToken = null;
      continue;
    }

    if (!res.ok) {
      throw new Error(`Blizzard API ${path} failed: HTTP ${res.status}`);
    }

    const data = (await res.json()) as T;
    return {
      data,
      lastModified: res.headers.get("last-modified"),
    };
  }

  throw new Error(`Blizzard API ${path} failed after retries`);
}
