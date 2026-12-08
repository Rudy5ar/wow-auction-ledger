export interface CoinParts {
  negative: boolean;
  gold: number;
  silver: number;
  copper: number;
}

export function splitCopper(copper: number): CoinParts {
  const rounded = Math.round(copper);
  const negative = rounded < 0;
  const abs = Math.abs(rounded);
  return {
    negative,
    gold: Math.floor(abs / 10_000),
    silver: Math.floor((abs % 10_000) / 100),
    copper: abs % 100,
  };
}

export function formatGoldText(copper: number | null | undefined): string {
  if (copper === null || copper === undefined || !Number.isFinite(copper)) return "—";
  const { negative, gold, silver, copper: c } = splitCopper(copper);
  const sign = negative ? "-" : "";
  if (gold > 0) {
    return `${sign}${gold.toLocaleString()}g ${String(silver).padStart(2, "0")}s`;
  }
  if (silver > 0) {
    return `${sign}${silver}s ${String(c).padStart(2, "0")}c`;
  }
  return `${sign}${c}c`;
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "never";
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs)) return "—";
  const mins = Math.max(0, Math.floor(diffMs / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function qualityColorClass(quality: string | null | undefined): string {
  switch ((quality ?? "COMMON").toUpperCase()) {
    case "POOR":
      return "text-[#9D9D9D]";
    case "UNCOMMON":
      return "text-[#2EE65B]";
    case "RARE":
      return "text-[#3EA6FF]";
    case "EPIC":
      return "text-[#C06BFF]";
    case "LEGENDARY":
      return "text-[#FF942E]";
    default:
      return "text-ink";
  }
}

export function wowheadClassicUrl(itemId: number): string {
  return `https://www.wowhead.com/classic/item=${itemId}`;
}
