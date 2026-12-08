import { splitCopper } from "@/lib/format";

export function CoinValue({
  copper,
  signed = false,
  className = "",
}: {
  copper: number | null | undefined;
  signed?: boolean;
  className?: string;
}) {
  if (copper === null || copper === undefined || !Number.isFinite(copper)) {
    return <span className={`font-mono-num text-ink-faint ${className}`}>—</span>;
  }

  const { negative, gold, silver, copper: c } = splitCopper(copper);
  const prefix = negative ? "-" : signed && copper > 0 ? "+" : "";
  const signTone = signed
    ? negative
      ? "text-loss"
      : copper > 0
        ? "text-profit"
        : "text-ink-dim"
    : "text-ink";

  return (
    <span className={`font-mono-num inline-flex items-baseline gap-1 whitespace-nowrap ${signTone} ${className}`}>
      {prefix ? <span>{prefix}</span> : null}
      {gold > 0 ? (
        <span>
          <span className="font-semibold">{gold.toLocaleString()}</span>
          <span className="ml-0.5 text-[11px] font-semibold text-gold">g</span>
        </span>
      ) : null}
      {gold > 0 || silver > 0 ? (
        <span>
          <span className="font-medium">{gold > 0 ? String(silver).padStart(2, "0") : silver}</span>
          <span className="ml-0.5 text-[11px] font-semibold text-silver">s</span>
        </span>
      ) : null}
      {gold === 0 ? (
        <span>
          <span>{silver > 0 ? String(c).padStart(2, "0") : c}</span>
          <span className="ml-0.5 text-[11px] font-semibold text-copper">c</span>
        </span>
      ) : null}
    </span>
  );
}
