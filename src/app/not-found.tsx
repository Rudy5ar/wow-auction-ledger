import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-start gap-4 rounded-lg border border-line bg-raised p-8">
      <div className="label-1">404 · Not Found</div>
      <h1 className="heading-1">Entry not in the ledger</h1>
      <p className="body-1">
        That item or page does not exist in the indexed WoW: Forever Auction House catalog.
      </p>
      <Link
        href="/"
        className="ledger-interactive mt-2 inline-flex h-10 items-center gap-2 rounded border border-gold bg-panel px-4 text-xs font-semibold text-gold hover:bg-gold/15"
      >
        <ArrowLeft size={14} strokeWidth={1.75} aria-hidden />
        Return to Craft Ledger
      </Link>
    </div>
  );
}
